mod catalog;
mod encoder;

use catalog::{build_flop_game, CatalogFormation, SpotCatalog};
use clap::{Parser, Subcommand};
use encoder::export_solved_spot;
use postflop_solver::*;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::time::Instant;

#[derive(Parser)]
#[command(name = "open-gto-batch", about = "Native Rust postflop batch solver & OGTO v1 exporter")]
struct Cli {
    #[arg(long, default_value = "catalog/spot-catalog.json")]
    catalog: PathBuf,

    #[command(subcommand)]
    command: Commands,
}

#[derive(Subcommand)]
enum Commands {
    /// Estimate 16-bit and 32-bit RAM usage for a formation on a flop
    Estimate {
        #[arg(long)]
        formation: String,
        #[arg(long)]
        flop: String,
    },
    /// Solve one formation on one flop and export OGTO v1 chunks
    Solve {
        #[arg(long)]
        formation: String,
        #[arg(long)]
        flop: String,
        #[arg(long, default_value = "out/v1")]
        out: PathBuf,
        #[arg(long, default_value_t = 0.5)]
        target_exploit: f64,
        #[arg(long, default_value_t = 250)]
        max_iterations: u32,
        #[arg(long, default_value_t = true)]
        compress_16bit: bool,
        #[arg(long, default_value_t = false)]
        write_br: bool,
    },
    /// Run the 5-flop calibration across Cash 100bb, MTT 40bb, and MTT 20bb
    Calibrate {
        #[arg(long, default_value = "../app/public/chunks/v1")]
        out: PathBuf,
        #[arg(long, default_value_t = 0.5)]
        target_exploit: f64,
        #[arg(long, default_value_t = 200)]
        max_iterations: u32,
        #[arg(long, default_value_t = false)]
        write_br: bool,
    },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ManifestFormation {
    id: String,
    label: String,
    game_type: String,
    formats: Vec<String>,
    stack_bb: u16,
    pot_type: String,
    oop_seat: String,
    ip_seat: String,
    starting_pot: i32,
    effective_stack: i32,
    rake_rate: f64,
    rake_cap: f64,
    ante_bb: f64,
    river_bet_sizes: String,
    river_raise_sizes: String,
}

impl From<&CatalogFormation> for ManifestFormation {
    fn from(f: &CatalogFormation) -> Self {
        Self {
            id: f.id.clone(),
            label: f.label.clone(),
            game_type: f.game_type.clone(),
            formats: f.formats.clone(),
            stack_bb: f.stack_bb,
            pot_type: f.pot_type.clone(),
            oop_seat: f.oop_seat.clone(),
            ip_seat: f.ip_seat.clone(),
            starting_pot: f.starting_pot,
            effective_stack: f.effective_stack,
            rake_rate: f.rake_rate,
            rake_cap: f.rake_cap,
            ante_bb: f.ante_bb,
            river_bet_sizes: f.river_bet_sizes.clone(),
            river_raise_sizes: f.river_raise_sizes.clone(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ManifestSpotEntry {
    spot_key: String,
    formation_id: String,
    flop: String,
    texture: String,
    flop_path: String,
    turn_base_path: String,
    exploitability_pct: f64,
    max_rounding_drift_pct: f64,
    flop_bytes_raw: usize,
    flop_bytes_br: usize,
    turn_chunk_count: usize,
    turn_bytes_br_total: usize,
    solved_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct PostflopManifest {
    version: u8,
    generated_at: String,
    formations: Vec<ManifestFormation>,
    spots: Vec<ManifestSpotEntry>,
}

fn solve_and_export_one(
    catalog: &SpotCatalog,
    formation_id: &str,
    flop_str: &str,
    out_root: &Path,
    target_exploit: f64,
    max_iterations: u32,
    use_16bit: bool,
    write_br: bool,
) -> Result<(ManifestSpotEntry, f64, f64), String> {
    let formation = catalog.find_formation(formation_id)?;
    let texture = catalog
        .flops
        .iter()
        .find(|f| f.board.eq_ignore_ascii_case(flop_str))
        .map(|f| f.texture.clone())
        .unwrap_or_else(|| "custom".to_string());

    let mut game = build_flop_game(formation, flop_str)?;
    let (mem32, mem16) = game.memory_usage();
    let est_mb = if use_16bit { mem16 } else { mem32 } as f64 / (1024.0 * 1024.0);

    println!(
        "Solving {} on {} ({:.1} MB {}, target <= {:.2}% pot)...",
        formation.id,
        flop_str,
        est_mb,
        if use_16bit { "16-bit" } else { "32-bit" },
        target_exploit
    );

    let start = Instant::now();
    game.allocate_memory(use_16bit);
    let target_chips = ((target_exploit / 100.0) * (formation.starting_pot as f64)) as f32;
    let final_exploit_chips = solve(&mut game, max_iterations, target_chips, true);
    let exploit_pct = ((final_exploit_chips as f64) / (formation.starting_pot as f64)) * 100.0;
    let elapsed_s = start.elapsed().as_secs_f64();

    let rel_spot = format!("{}/{}", formation.id, flop_str);
    let spot_dir = out_root.join(&formation.id).join(flop_str);
    let stats = export_solved_spot(&mut game, exploit_pct, use_16bit, &spot_dir, write_br)?;

    println!(
        "  Done in {:.2}s | exploit={:.3}% | flop={:.1} KB raw ({:.1} KB br) | {} turn chunks ({:.1} KB br) | max drift={:.2}%",
        elapsed_s,
        exploit_pct,
        stats.flop_bytes_raw as f64 / 1024.0,
        stats.flop_bytes_br as f64 / 1024.0,
        stats.turn_chunk_count,
        stats.turn_bytes_br_total as f64 / 1024.0,
        stats.max_rounding_drift_pct,
    );

    let entry = ManifestSpotEntry {
        spot_key: format!("{}:{}", formation.id, flop_str),
        formation_id: formation.id.clone(),
        flop: flop_str.to_string(),
        texture,
        flop_path: format!("{rel_spot}/flop.bin"),
        turn_base_path: format!("{rel_spot}/turn"),
        exploitability_pct: (exploit_pct * 1000.0).round() / 1000.0,
        max_rounding_drift_pct: stats.max_rounding_drift_pct,
        flop_bytes_raw: stats.flop_bytes_raw,
        flop_bytes_br: stats.flop_bytes_br,
        turn_chunk_count: stats.turn_chunk_count,
        turn_bytes_br_total: stats.turn_bytes_br_total,
        solved_at: "2026-12-07".to_string(),
    };

    Ok((entry, elapsed_s, est_mb))
}

fn upsert_manifest(
    catalog: &SpotCatalog,
    out_root: &Path,
    new_entries: Vec<ManifestSpotEntry>,
) -> Result<(), String> {
    let manifest_path = out_root.join("manifest.json");
    let mut existing_spots: Vec<ManifestSpotEntry> = if manifest_path.exists() {
        let raw = std::fs::read_to_string(&manifest_path)
            .map_err(|e| format!("Failed reading manifest: {e}"))?;
        serde_json::from_str::<PostflopManifest>(&raw)
            .map(|m| m.spots)
            .unwrap_or_default()
    } else {
        Vec::new()
    };

    for entry in new_entries {
        if let Some(pos) = existing_spots.iter().position(|s| s.spot_key == entry.spot_key) {
            existing_spots[pos] = entry;
        } else {
            existing_spots.push(entry);
        }
    }

    let manifest = PostflopManifest {
        version: 1,
        generated_at: "2026-12-07".to_string(),
        formations: catalog.formations.iter().map(ManifestFormation::from).collect(),
        spots: existing_spots,
    };

    let json = serde_json::to_string_pretty(&manifest)
        .map_err(|e| format!("Manifest serialization failed: {e}"))?;
    std::fs::write(&manifest_path, json).map_err(|e| format!("Failed writing manifest: {e}"))?;
    Ok(())
}

fn main() {
    let cli = Cli::parse();
    let catalog = SpotCatalog::load(&cli.catalog).unwrap_or_else(|e| {
        eprintln!("Error: {e}");
        std::process::exit(1);
    });

    match cli.command {
        Commands::Estimate { formation, flop } => {
            let f = catalog.find_formation(&formation).unwrap_or_else(|e| {
                eprintln!("Error: {e}");
                std::process::exit(1);
            });
            let game = build_flop_game(f, &flop).unwrap_or_else(|e| {
                eprintln!("Error: {e}");
                std::process::exit(1);
            });
            let (mem32, mem16) = game.memory_usage();
            println!(
                "{} on {}: 32-bit = {:.1} MB | 16-bit = {:.1} MB",
                f.id,
                flop,
                mem32 as f64 / (1024.0 * 1024.0),
                mem16 as f64 / (1024.0 * 1024.0),
            );
        }
        Commands::Solve {
            formation,
            flop,
            out,
            target_exploit,
            max_iterations,
            compress_16bit,
            write_br,
        } => {
            let (entry, _, _) = solve_and_export_one(
                &catalog,
                &formation,
                &flop,
                &out,
                target_exploit,
                max_iterations,
                compress_16bit,
                write_br,
            )
            .unwrap_or_else(|e| {
                eprintln!("Solve failed: {e}");
                std::process::exit(1);
            });
            upsert_manifest(&catalog, &out, vec![entry]).unwrap_or_else(|e| {
                eprintln!("Manifest error: {e}");
                std::process::exit(1);
            });
        }
        Commands::Calibrate {
            out,
            target_exploit,
            max_iterations,
            write_br,
        } => {
            // 5 representative spots spanning Cash 100bb, MTT 40bb, MTT 20bb & diverse textures
            let calibration_spots = [
                ("cash-100bb-btn-bb-srp", "As7d2c"),
                ("cash-100bb-btn-bb-3bp", "KsQd8c"),
                ("mtt-40bb-btn-bb-srp", "JsTs6d"),
                ("mtt-40bb-lj-bb-srp", "KsKd7c"),
                ("mtt-20bb-btn-bb-srp", "As9s4s"),
            ];

            let mut entries = Vec::new();
            println!("\n=== Phase 2 5-Flop Calibration Gate ===\n");
            for (formation_id, flop) in calibration_spots {
                match solve_and_export_one(
                    &catalog,
                    formation_id,
                    flop,
                    &out,
                    target_exploit,
                    max_iterations,
                    true,
                    write_br,
                ) {
                    Ok((entry, _, _)) => entries.push(entry),
                    Err(e) => {
                        eprintln!("Calibration failed on {formation_id} {flop}: {e}");
                        std::process::exit(1);
                    }
                }
            }
            upsert_manifest(&catalog, &out, entries).unwrap_or_else(|e| {
                eprintln!("Manifest error: {e}");
                std::process::exit(1);
            });
            println!("\nCalibration manifest written to {}/manifest.json", out.display());
        }
    }
}
