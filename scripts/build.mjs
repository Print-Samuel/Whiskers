// Copies the R sources the page needs into docs/r and builds the single downloadable whiskers.R
import fs from 'fs';
fs.mkdirSync('docs/r', { recursive: true });
for (const f of ['cld.R', 'stats.R', 'more.R', 'plots.R', 'json.R', 'api.R']) fs.copyFileSync('R/' + f, 'docs/r/' + f);
const core = ['cld.R', 'stats.R', 'more.R', 'plots.R'].map(f => `# ---- ${f} ----\n` + fs.readFileSync('R/' + f, 'utf8')).join('\n');
fs.writeFileSync('docs/r/whiskers.R', `# Whiskers core: base R only, no packages needed.\n# Usage: source("whiskers.R"); res <- compare_groups(data, "value", "group"); plot_groups(...)\n\n` + core);
console.log('built docs/r');
