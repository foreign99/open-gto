use postflop_solver::*;
use std::collections::HashMap;
use std::io::Write;

const MAGIC: &[u8; 4] = b"OGTO";
const VERSION: u8 = 1;
const PRUNE_ACTION_MIN_FREQ: f64 = 0.03;
const TURN_LINE_MIN_REACH: f64 = 0.01;

#[derive(Debug, Clone)]
pub struct ExportStats {
    pub flop_bytes_raw: usize,
    pub flop_bytes_br: usize,
    pub turn_chunk_count: usize,
    pub turn_bytes_br_total: usize,
    pub max_rounding_drift_pct: f64,
}

#[derive(Debug, Clone)]
pub struct EncodedAction {
    pub kind: u8,
    pub amount: u16,
    pub pot_pct: u16,
    pub agg_freq_bps: u16,
    pub child_idx: u16,
}

#[derive(Debug, Clone)]
pub enum EncodedNode {
    Decision {
        acting_player: u8,
        pot: u16,
        remaining_stack: u16,
        reach_bps: u16,
        actions: Vec<EncodedAction>,
        strategies: Vec<u8>,
        acting_weights: Vec<u8>,
    },
    Chance {
        pot: u16,
        remaining_stack: u16,
        reach_bps: u16,
        line_id: String,
        has_turn_chunks: bool,
        oop_weights: Vec<u8>,
        ip_weights: Vec<u8>,
    },
    TurnLeaf {
        pot: u16,
        remaining_stack: u16,
        reach_bps: u16,
        oop_weights: Vec<u8>,
        ip_weights: Vec<u8>,
    },
    Terminal {
        pot: u16,
        remaining_stack: u16,
        reach_bps: u16,
    },
}

fn action_to_kind_amount(action: Action) -> (u8, i32) {
    match action {
        Action::Fold => (0, 0),
        Action::Check => (1, 0),
        Action::Call => (2, 0),
        Action::Bet(a) => (3, a),
        Action::Raise(a) => (4, a),
        Action::AllIn(a) => (5, a),
        _ => (1, 0),
    }
}

fn action_slug(action: Action, pot: i32) -> String {
    match action {
        Action::Fold => "f".to_string(),
        Action::Check => "x".to_string(),
        Action::Call => "c".to_string(),
        Action::Bet(a) => format!("b{}", ((a as f64 / pot.max(1) as f64) * 100.0).round() as i32),
        Action::Raise(a) => format!("r{}", ((a as f64 / pot.max(1) as f64) * 100.0).round() as i32),
        Action::AllIn(_) => "ai".to_string(),
        _ => "u".to_string(),
    }
}

fn quantize_weights(weights: &[f32]) -> Vec<u8> {
    weights
        .iter()
        .map(|&w| (w.clamp(0.0, 1.0) * 255.0).round() as u8)
        .collect()
}

/// Largest-remainder rounding of probabilities summing to 1.0 into 5%-step integers summing to 20.
fn quantize_strategy_row(probs: &[f64]) -> Vec<u8> {
    let n = probs.len();
    if n == 0 {
        return Vec::new();
    }
    let scaled: Vec<f64> = probs.iter().map(|&p| p.clamp(0.0, 1.0) * 20.0).collect();
    let mut floors: Vec<u8> = scaled.iter().map(|&v| v.floor() as u8).collect();
    let sum: u8 = floors.iter().sum();

    if sum < 20 {
        let mut remainders: Vec<(usize, f64)> = scaled
            .iter()
            .enumerate()
            .map(|(i, &v)| (i, v - v.floor()))
            .collect();
        remainders.sort_by(|a, b| b.1.total_cmp(&a.1));
        for &(idx, _) in remainders.iter().take((20 - sum) as usize) {
            floors[idx] += 1;
        }
    } else if sum > 20 {
        let mut excess = sum - 20;
        while excess > 0 {
            if let Some((idx, _)) = floors.iter().enumerate().max_by_key(|&(_, &v)| v) {
                floors[idx] -= 1;
                excess -= 1;
            } else {
                break;
            }
        }
    }
    floors
}

/// Computes canonical turn card mapping & suit permutation for flop suit isomorphism.
pub fn compute_turn_isomorphism(flop: [Card; 3]) -> ([u8; 52], [[u8; 4]; 52], Vec<u8>) {
    let mut flop_suit_ranks: [Vec<u8>; 4] = Default::default();
    for &c in &flop {
        flop_suit_ranks[(c & 3) as usize].push(c >> 2);
    }
    for ranks in &mut flop_suit_ranks {
        ranks.sort_unstable();
    }

    // Group suits that share identical flop rank signatures (e.g. off-flop suits on two-tone/monotone).
    let mut suit_groups: HashMap<Vec<u8>, Vec<u8>> = HashMap::new();
    for suit in 0..4u8 {
        suit_groups
            .entry(flop_suit_ranks[suit as usize].clone())
            .or_default()
            .push(suit);
    }

    let mut iso_card = [255u8; 52];
    let mut suit_perm = [[0, 1, 2, 3]; 52];
    let mut canonical_cards = Vec::new();

    for card in 0..52u8 {
        if flop.contains(&card) {
            iso_card[card as usize] = 255;
            continue;
        }
        let rank = card >> 2;
        let suit = card & 3;
        let group = &suit_groups[&flop_suit_ranks[suit as usize]];
        let canon_suit = group[0];
        let canon_card = (rank << 2) | canon_suit;
        iso_card[card as usize] = canon_card;

        let mut perm = [0u8, 1, 2, 3];
        if suit != canon_suit {
            perm[suit as usize] = canon_suit;
            perm[canon_suit as usize] = suit;
        }
        suit_perm[card as usize] = perm;

        if card == canon_card {
            canonical_cards.push(card);
        }
    }

    (iso_card, suit_perm, canonical_cards)
}

fn current_pot_and_stack(game: &PostFlopGame) -> (i32, i32) {
    let bets = game.total_bet_amount();
    let cfg = game.tree_config();
    let pot = cfg.starting_pot + bets[0] + bets[1];
    let max_bet = bets[0].max(bets[1]);
    let remaining = (cfg.effective_stack - max_bet).max(0);
    (pot, remaining)
}

fn nearest_kept_action(pruned_idx: usize, actions: &[Action], kept: &[usize]) -> usize {
    let (_, pruned_amt) = action_to_kind_amount(actions[pruned_idx]);
    let mut best_pos = 0;
    let mut best_dist = i32::MAX;
    for (pos, &k_idx) in kept.iter().enumerate() {
        let (_, k_amt) = action_to_kind_amount(actions[k_idx]);
        let dist = (pruned_amt - k_amt).abs();
        if dist < best_dist {
            best_dist = dist;
            best_pos = pos;
        }
    }
    best_pos
}

struct WalkContext {
    nodes: Vec<EncodedNode>,
    turn_lines: Vec<(String, Vec<usize>, f64)>,
    root_weight_sum: f64,
    max_drift: f64,
    is_flop: bool,
}

fn walk_tree(game: &mut PostFlopGame, ctx: &mut WalkContext, line_slugs: &mut Vec<String>) -> u16 {
    let (pot, remaining_stack) = current_pot_and_stack(game);
    let w0_sum: f64 = game.weights(0).iter().map(|&w| w as f64).sum();
    let w1_sum: f64 = game.weights(1).iter().map(|&w| w as f64).sum();
    let reach = if ctx.root_weight_sum > 0.0 {
        ((w0_sum + w1_sum) / ctx.root_weight_sum).clamp(0.0, 1.0)
    } else {
        0.0
    };
    let reach_bps = (reach * 10000.0).round() as u16;

    if game.is_terminal_node() {
        let idx = ctx.nodes.len() as u16;
        ctx.nodes.push(EncodedNode::Terminal {
            pot: pot as u16,
            remaining_stack: remaining_stack as u16,
            reach_bps,
        });
        return idx;
    }

    if game.is_chance_node() {
        let idx = ctx.nodes.len() as u16;
        let oop_weights = quantize_weights(game.weights(0));
        let ip_weights = quantize_weights(game.weights(1));

        if ctx.is_flop {
            let line_id = if line_slugs.is_empty() {
                "root".to_string()
            } else {
                line_slugs.join("-")
            };
            let has_turn_chunks = reach >= TURN_LINE_MIN_REACH;
            if has_turn_chunks {
                ctx.turn_lines
                    .push((line_id.clone(), game.history().to_vec(), reach));
            }
            ctx.nodes.push(EncodedNode::Chance {
                pot: pot as u16,
                remaining_stack: remaining_stack as u16,
                reach_bps,
                line_id,
                has_turn_chunks,
                oop_weights,
                ip_weights,
            });
        } else {
            ctx.nodes.push(EncodedNode::TurnLeaf {
                pot: pot as u16,
                remaining_stack: remaining_stack as u16,
                reach_bps,
                oop_weights,
                ip_weights,
            });
        }
        return idx;
    }

    let player = game.current_player();
    let actions = game.available_actions().to_vec();
    let strategy = game.strategy();
    let num_hands = game.private_cards(player).len();
    let weights = game.weights(player).to_vec();
    let weight_total: f64 = weights.iter().map(|&w| w as f64).sum();

    // Compute exact aggregate frequency per action
    let mut agg_freqs = vec![0.0f64; actions.len()];
    if weight_total > 0.0 {
        for a in 0..actions.len() {
            let slice = &strategy[a * num_hands..(a + 1) * num_hands];
            let weighted: f64 = slice
                .iter()
                .zip(weights.iter())
                .map(|(&p, &w)| p as f64 * w as f64)
                .sum();
            agg_freqs[a] = weighted / weight_total;
        }
    }

    // Prune actions below 3% (always keep at least 1 action)
    let mut kept_indices: Vec<usize> = agg_freqs
        .iter()
        .enumerate()
        .filter_map(|(i, &f)| if f >= PRUNE_ACTION_MIN_FREQ { Some(i) } else { None })
        .collect();
    if kept_indices.is_empty() {
        let best = agg_freqs
            .iter()
            .enumerate()
            .max_by(|a, b| a.1.total_cmp(b.1))
            .map(|(i, _)| i)
            .unwrap_or(0);
        kept_indices.push(best);
    }

    // Map every pruned action to nearest kept action
    let mut remap: Vec<usize> = vec![0; actions.len()];
    for (orig_idx, target) in remap.iter_mut().enumerate() {
        if let Some(pos) = kept_indices.iter().position(|&k| k == orig_idx) {
            *target = pos;
        } else {
            *target = nearest_kept_action(orig_idx, &actions, &kept_indices);
        }
    }

    // Build quantized strategy matrix & measure max drift
    let kept_len = kept_indices.len();
    let mut quantized_strategies = Vec::with_capacity(num_hands * kept_len);
    let mut kept_agg_weighted = vec![0.0f64; kept_len];
    let mut post_quant_weighted = vec![0.0f64; kept_len];

    for h in 0..num_hands {
        let mut merged = vec![0.0f64; kept_len];
        for orig_a in 0..actions.len() {
            let p = strategy[orig_a * num_hands + h] as f64;
            merged[remap[orig_a]] += p;
        }
        let qrow = quantize_strategy_row(&merged);
        let w = weights[h] as f64;
        for k in 0..kept_len {
            kept_agg_weighted[k] += merged[k] * w;
            post_quant_weighted[k] += (qrow[k] as f64 / 20.0) * w;
        }
        quantized_strategies.extend_from_slice(&qrow);
    }

    if weight_total > 0.0 {
        for k in 0..kept_len {
            let orig_agg = agg_freqs[kept_indices[k]];
            let quant_agg = post_quant_weighted[k] / weight_total;
            let drift = (orig_agg - quant_agg).abs() * 100.0;
            if drift > ctx.max_drift {
                ctx.max_drift = drift;
            }
        }
    }

    // Reserve slot for this node before recursing so root stays at index 0
    let my_idx = ctx.nodes.len() as u16;
    ctx.nodes.push(EncodedNode::Terminal {
        pot: 0,
        remaining_stack: 0,
        reach_bps: 0,
    });

    let history = game.history().to_vec();
    let mut encoded_actions = Vec::with_capacity(kept_len);

    for (k_pos, &orig_a) in kept_indices.iter().enumerate() {
        let act = actions[orig_a];
        let (kind, amt) = action_to_kind_amount(act);
        let pot_pct = if amt > 0 && pot > 0 {
            ((amt as f64 / pot as f64) * 100.0).round() as u16
        } else {
            0
        };
        let agg_pct = if weight_total > 0.0 {
            post_quant_weighted[k_pos] / weight_total
        } else {
            0.0
        };

        game.play(orig_a);
        line_slugs.push(action_slug(act, pot));
        let child_idx = walk_tree(game, ctx, line_slugs);
        line_slugs.pop();
        game.apply_history(&history);

        encoded_actions.push(EncodedAction {
            kind,
            amount: amt.max(0) as u16,
            pot_pct,
            agg_freq_bps: (agg_pct * 10000.0).round() as u16,
            child_idx,
        });
    }

    ctx.nodes[my_idx as usize] = EncodedNode::Decision {
        acting_player: player as u8,
        pot: pot as u16,
        remaining_stack: remaining_stack as u16,
        reach_bps,
        actions: encoded_actions,
        strategies: quantized_strategies,
        acting_weights: quantize_weights(&weights),
    };

    my_idx
}

fn serialize_chunk(
    street: u8,
    board: &[Card],
    starting_pot: u16,
    effective_stack: u16,
    exploitability_bps: u16,
    is_16bit: bool,
    oop_combos: &[(Card, Card)],
    ip_combos: &[(Card, Card)],
    turn_iso: Option<(&[u8; 52], &[[u8; 4]; 52])>,
    nodes: &[EncodedNode],
) -> Vec<u8> {
    let mut out = Vec::with_capacity(16_384);
    out.extend_from_slice(MAGIC);
    out.push(VERSION);
    out.push(street);
    out.push(board.len() as u8);
    for i in 0..4 {
        out.push(*board.get(i).unwrap_or(&255));
    }
    out.extend_from_slice(&starting_pot.to_le_bytes());
    out.extend_from_slice(&effective_stack.to_le_bytes());
    out.extend_from_slice(&exploitability_bps.to_le_bytes());
    out.push(if is_16bit { 1 } else { 0 });

    out.extend_from_slice(&(oop_combos.len() as u16).to_le_bytes());
    for &(c1, c2) in oop_combos {
        let packed = (c1 as u16) | ((c2 as u16) << 8);
        out.extend_from_slice(&packed.to_le_bytes());
    }
    out.extend_from_slice(&(ip_combos.len() as u16).to_le_bytes());
    for &(c1, c2) in ip_combos {
        let packed = (c1 as u16) | ((c2 as u16) << 8);
        out.extend_from_slice(&packed.to_le_bytes());
    }

    if let Some((iso_card, suit_perm)) = turn_iso {
        out.extend_from_slice(iso_card);
        for perm in suit_perm {
            out.extend_from_slice(perm);
        }
    }

    out.extend_from_slice(&(nodes.len() as u16).to_le_bytes());
    for node in nodes {
        match node {
            EncodedNode::Decision {
                acting_player,
                pot,
                remaining_stack,
                reach_bps,
                actions,
                strategies,
                acting_weights,
            } => {
                out.push(0);
                out.push(*acting_player);
                out.extend_from_slice(&pot.to_le_bytes());
                out.extend_from_slice(&remaining_stack.to_le_bytes());
                out.extend_from_slice(&reach_bps.to_le_bytes());
                out.push(actions.len() as u8);
                for act in actions {
                    out.push(act.kind);
                    out.extend_from_slice(&act.amount.to_le_bytes());
                    out.extend_from_slice(&act.pot_pct.to_le_bytes());
                    out.extend_from_slice(&act.agg_freq_bps.to_le_bytes());
                    out.extend_from_slice(&act.child_idx.to_le_bytes());
                }
                out.extend_from_slice(strategies);
                out.extend_from_slice(acting_weights);
            }
            EncodedNode::Chance {
                pot,
                remaining_stack,
                reach_bps,
                line_id,
                has_turn_chunks,
                oop_weights,
                ip_weights,
            } => {
                out.push(1);
                out.push(255);
                out.extend_from_slice(&pot.to_le_bytes());
                out.extend_from_slice(&remaining_stack.to_le_bytes());
                out.extend_from_slice(&reach_bps.to_le_bytes());
                let bytes = line_id.as_bytes();
                out.push(bytes.len() as u8);
                out.extend_from_slice(bytes);
                out.push(if *has_turn_chunks { 1 } else { 0 });
                out.extend_from_slice(oop_weights);
                out.extend_from_slice(ip_weights);
            }
            EncodedNode::TurnLeaf {
                pot,
                remaining_stack,
                reach_bps,
                oop_weights,
                ip_weights,
            } => {
                out.push(2);
                out.push(255);
                out.extend_from_slice(&pot.to_le_bytes());
                out.extend_from_slice(&remaining_stack.to_le_bytes());
                out.extend_from_slice(&reach_bps.to_le_bytes());
                out.extend_from_slice(oop_weights);
                out.extend_from_slice(ip_weights);
            }
            EncodedNode::Terminal {
                pot,
                remaining_stack,
                reach_bps,
            } => {
                out.push(3);
                out.push(255);
                out.extend_from_slice(&pot.to_le_bytes());
                out.extend_from_slice(&remaining_stack.to_le_bytes());
                out.extend_from_slice(&reach_bps.to_le_bytes());
            }
        }
    }

    out
}

pub fn brotli_compress(data: &[u8]) -> Result<Vec<u8>, String> {
    let mut out = Vec::new();
    {
        let mut writer = brotli::CompressorWriter::new(&mut out, 4096, 9, 22);
        writer
            .write_all(data)
            .map_err(|e| format!("Brotli compression failed: {e}"))?;
    }
    Ok(out)
}

pub fn export_solved_spot(
    game: &mut PostFlopGame,
    exploitability_pct: f64,
    is_16bit: bool,
    spot_out_dir: &std::path::Path,
    write_br: bool,
) -> Result<ExportStats, String> {
    std::fs::create_dir_all(spot_out_dir)
        .map_err(|e| format!("Failed creating {}: {e}", spot_out_dir.display()))?;

    game.apply_history(&[]);
    let cfg = game.tree_config().clone();
    let flop = game.card_config().flop;
    let oop_combos = game.private_cards(0).to_vec();
    let ip_combos = game.private_cards(1).to_vec();
    let root_w0: f64 = game.weights(0).iter().map(|&w| w as f64).sum();
    let root_w1: f64 = game.weights(1).iter().map(|&w| w as f64).sum();
    let root_weight_sum = root_w0 + root_w1;

    let (iso_card, suit_perm, canonical_turn_cards) = compute_turn_isomorphism(flop);

    let mut flop_ctx = WalkContext {
        nodes: Vec::new(),
        turn_lines: Vec::new(),
        root_weight_sum,
        max_drift: 0.0,
        is_flop: true,
    };
    let mut slugs = Vec::new();
    walk_tree(game, &mut flop_ctx, &mut slugs);

    let exploitability_bps = (exploitability_pct * 100.0).round() as u16;
    let flop_raw = serialize_chunk(
        0,
        &flop,
        cfg.starting_pot as u16,
        cfg.effective_stack as u16,
        exploitability_bps,
        is_16bit,
        &oop_combos,
        &ip_combos,
        Some((&iso_card, &suit_perm)),
        &flop_ctx.nodes,
    );
    let flop_br = brotli_compress(&flop_raw)?;

    std::fs::write(spot_out_dir.join("flop.bin"), &flop_raw)
        .map_err(|e| format!("Failed writing flop.bin: {e}"))?;
    if write_br {
        std::fs::write(spot_out_dir.join("flop.bin.br"), &flop_br)
            .map_err(|e| format!("Failed writing flop.bin.br: {e}"))?;
    }

    let mut turn_chunk_count = 0usize;
    let mut turn_bytes_br_total = 0usize;
    let mut max_drift = flop_ctx.max_drift;

    // Export lazy Tier B turn chunks for every flop line reached >= 1% across canonical turn cards
    for (line_id, line_history, _) in &flop_ctx.turn_lines {
        let line_dir = spot_out_dir.join("turn").join(line_id);
        std::fs::create_dir_all(&line_dir)
            .map_err(|e| format!("Failed creating {}: {e}", line_dir.display()))?;

        game.apply_history(line_history);
        let possible = game.possible_cards();

        for &turn_card in &canonical_turn_cards {
            if possible & (1u64 << turn_card) == 0 {
                continue;
            }
            game.apply_history(line_history);
            game.play(turn_card as usize);

            let tw0: f64 = game.weights(0).iter().map(|&w| w as f64).sum();
            let tw1: f64 = game.weights(1).iter().map(|&w| w as f64).sum();
            let mut turn_ctx = WalkContext {
                nodes: Vec::new(),
                turn_lines: Vec::new(),
                root_weight_sum: tw0 + tw1,
                max_drift: 0.0,
                is_flop: false,
            };
            let mut turn_slugs = Vec::new();
            walk_tree(game, &mut turn_ctx, &mut turn_slugs);
            if turn_ctx.max_drift > max_drift {
                max_drift = turn_ctx.max_drift;
            }

            let board4 = [flop[0], flop[1], flop[2], turn_card];
            let turn_raw = serialize_chunk(
                1,
                &board4,
                cfg.starting_pot as u16,
                cfg.effective_stack as u16,
                exploitability_bps,
                is_16bit,
                &oop_combos,
                &ip_combos,
                None,
                &turn_ctx.nodes,
            );
            let turn_br = brotli_compress(&turn_raw)?;
            let card_name = card_to_string(turn_card).unwrap_or_else(|_| format!("{turn_card}"));
            std::fs::write(line_dir.join(format!("{card_name}.bin")), &turn_raw)
                .map_err(|e| format!("Failed writing turn chunk {card_name}.bin: {e}"))?;
            if write_br {
                std::fs::write(line_dir.join(format!("{card_name}.bin.br")), &turn_br)
                    .map_err(|e| format!("Failed writing turn chunk {card_name}.bin.br: {e}"))?;
            }
            turn_chunk_count += 1;
            turn_bytes_br_total += turn_br.len();
        }
    }

    Ok(ExportStats {
        flop_bytes_raw: flop_raw.len(),
        flop_bytes_br: flop_br.len(),
        turn_chunk_count,
        turn_bytes_br_total,
        max_rounding_drift_pct: (max_drift * 100.0).round() / 100.0,
    })
}
