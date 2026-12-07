use postflop_solver::*;
use serde::{Deserialize, Serialize};
use std::str::FromStr;

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogFlop {
    pub board: String,
    pub texture: String,
    pub label: String,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogFormation {
    pub id: String,
    pub label: String,
    pub game_type: String,
    pub formats: Vec<String>,
    pub stack_bb: u16,
    pub pot_type: String,
    pub oop_seat: String,
    pub ip_seat: String,
    pub starting_pot: i32,
    pub effective_stack: i32,
    pub rake_rate: f64,
    pub rake_cap: f64,
    pub ante_bb: f64,
    pub oop_range: String,
    pub ip_range: String,
    pub flop_bet_sizes: String,
    pub flop_raise_sizes: String,
    pub turn_bet_sizes: String,
    pub turn_raise_sizes: String,
    pub river_bet_sizes: String,
    pub river_raise_sizes: String,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct SpotCatalog {
    pub version: u8,
    pub flops: Vec<CatalogFlop>,
    pub formations: Vec<CatalogFormation>,
}

impl SpotCatalog {
    pub fn load(path: &std::path::Path) -> Result<Self, String> {
        let raw = std::fs::read_to_string(path)
            .map_err(|e| format!("Failed to read catalog {}: {e}", path.display()))?;
        serde_json::from_str(&raw).map_err(|e| format!("Invalid catalog JSON: {e}"))
    }

    pub fn find_formation(&self, id: &str) -> Result<&CatalogFormation, String> {
        self.formations
            .iter()
            .find(|f| f.id == id)
            .ok_or_else(|| format!("Formation '{id}' not found in catalog"))
    }
}

pub fn build_flop_game(formation: &CatalogFormation, flop_str: &str) -> Result<PostFlopGame, String> {
    let flop = flop_from_str(flop_str)?;
    let oop_range = Range::from_str(&formation.oop_range)?;
    let ip_range = Range::from_str(&formation.ip_range)?;

    let card_config = CardConfig {
        range: [oop_range, ip_range],
        flop,
        turn: NOT_DEALT,
        river: NOT_DEALT,
    };

    let flop_sizes = BetSizeOptions::try_from((
        formation.flop_bet_sizes.as_str(),
        formation.flop_raise_sizes.as_str(),
    ))?;
    let turn_sizes = BetSizeOptions::try_from((
        formation.turn_bet_sizes.as_str(),
        formation.turn_raise_sizes.as_str(),
    ))?;
    // Offline flop+turn solve uses compact 2-size river abstraction without river raises
    // to cut RAM and batch time by ~5x, while manifest.json preserves full 3-size river
    // trees + raises for Tier C live browser river solves.
    let river_sizes = BetSizeOptions::try_from((
        if formation.pot_type == "SRP" && formation.stack_bb >= 40 {
            "50%, 125%"
        } else {
            formation.river_bet_sizes.as_str()
        },
        "",
    ))?;

    let add_allin_threshold = if formation.stack_bb <= 20 { 1.2 } else { 1.5 };

    let tree_config = TreeConfig {
        initial_state: BoardState::Flop,
        starting_pot: formation.starting_pot,
        effective_stack: formation.effective_stack,
        rake_rate: formation.rake_rate,
        rake_cap: formation.rake_cap,
        flop_bet_sizes: [flop_sizes.clone(), flop_sizes],
        turn_bet_sizes: [turn_sizes.clone(), turn_sizes],
        river_bet_sizes: [river_sizes.clone(), river_sizes],
        turn_donk_sizes: None,
        river_donk_sizes: None,
        add_allin_threshold,
        force_allin_threshold: 0.15,
        merging_threshold: 0.1,
    };

    let action_tree = ActionTree::new(tree_config)?;
    PostFlopGame::with_config(card_config, action_tree)
}
