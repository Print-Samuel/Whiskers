// Live sanity checks on the chosen columns. level: 'error' blocks the analysis, 'warn' and 'info' do not.
export function validate(info, layout, ds, lang) {
  const es = lang === 'es', L = (a, b) => es ? b : a, out = [], add = (level, text) => out.push({ level, text });
  const name = j => info.names[j], col = j => info.cols[j], q = s => (es ? '«' + s + '»' : '“' + s + '”');
  const nRows = info.nRows;
  // header row
  const generic = info.names.filter(n => /^Column \d+$/.test(n)).length, numericHead = info.names.filter(n => n !== '' && !isNaN(Number(String(n).replace(',', '.')))).length;
  if (info.names.length && (generic >= info.names.length / 2 || numericHead >= info.names.length / 2)) add('warn', L('The header row looks like data (numbers or empty names). Check “Header row”.', 'La fila de cabecera parece contener datos (números o nombres vacíos). Revisa «Fila de cabecera».'));
  if (nRows < 4) add('error', L('The table has fewer than 4 data rows: there is nothing to compare.', 'La tabla tiene menos de 4 filas de datos: no hay nada que comparar.'));

  if (layout.mode === 'none' || !layout.mode) { add('error', L('No numeric column found. Check the header row or the file.', 'No se encuentra ninguna columna numérica. Revisa la fila de cabecera o el archivo.')); return out; }
  if (layout.mode === 'wide') {
    const cols = layout.cols || [];
    if (cols.length < 2) add('error', L('Tick at least two columns: each one is a group.', 'Marca al menos dos columnas: cada una es un grupo.'));
    cols.forEach(j => { if (col(j).id) add('warn', L(`${q(name(j))} looks like a replicate number (1, 2, 3…), not a measurement.`, `${q(name(j))} parece el número de réplica (1, 2, 3…), no una medida.`)); });
  } else {
    const g = layout.group, v = layout.value, f = layout.factor2;
    if (g === v) add('error', L('Group column and value column are the same. Choose different columns.', 'La columna de grupos y la de valores son la misma. Elige columnas distintas.'));
    if (f != null && f === g) add('error', L('The second factor is the same column as the groups.', 'El segundo factor es la misma columna que los grupos.'));
    if (f != null && f === v) add('error', L('The second factor is the same column as the values.', 'El segundo factor es la misma columna que los valores.'));
    const vc = col(v);
    if (vc && (vc.kind === 'text' || vc.kind === 'empty')) add('error', L(`${q(name(v))} has no numbers, so it cannot be the value column. Pick a column you measured.`, `${q(name(v))} no tiene números, así que no puede ser la columna de valores. Elige una columna que hayas medido.`));
    else if (vc && vc.kind === 'mixed') add('warn', L(`${q(name(v))} mixes numbers and text (${vc.nText} text cell(s), e.g. “${(vc.bad || [])[0] ?? ''}”). Those cells are ignored.`, `${q(name(v))} mezcla números y texto (${vc.nText} celda(s) de texto, p. ej. «${(vc.bad || [])[0] ?? ''}»). Esas celdas se ignoran.`));
    if (vc && vc.id) add('warn', L(`${q(name(v))} looks like a replicate number (1, 2, 3…), not a measurement. If so, the results mean nothing: choose the column you measured.`, `${q(name(v))} parece el número de réplica (1, 2, 3…), no una medida. Si es así, los resultados no significan nada: elige la columna que mediste.`));
    const gc = col(g);
    if (gc && gc.kind === 'number' && !gc.id) {
      const u = new Set(info.body.map(r => r[g]).filter(x => x !== null && x !== '')).size;
      if (u > 8 && u > nRows / 2) add('warn', L(`${q(name(g))} is numeric with ${u} different values: it looks like a measurement, not a grouping column.`, `${q(name(g))} es numérica con ${u} valores distintos: parece una medida, no una columna de grupos.`));
    }
    if (gc && gc.id) add('warn', L(`${q(name(g))} looks like a replicate number: it should not be used to define groups.`, `${q(name(g))} parece el número de réplica: no debería definir grupos.`));
    if (f != null) { const fc = col(f); if (fc && fc.kind === 'number') { const u = new Set(info.body.map(r => r[f])).size; if (u > 8) add('warn', L(`${q(name(f))} has ${u} different values: too many levels for a second factor.`, `${q(name(f))} tiene ${u} valores distintos: demasiados niveles para un segundo factor.`)); } }
  }
  if (ds && !ds.error && ds.n) {
    const cnt = {}; ds.group.forEach(x => cnt[x] = (cnt[x] || 0) + 1);
    const names = Object.keys(cnt), ns = names.map(n => cnt[n]), k = names.length;
    if (k < 2) add('error', L(`There is only ${k} group, so there is nothing to compare. Check the group column.`, `Solo hay ${k} grupo, así que no hay nada que comparar. Revisa la columna de grupos.`));
    else if (k === ds.n) add('error', L('Every row is its own group (one observation each). The group column should repeat: WT, WT, WT, mutant, mutant…', 'Cada fila es su propio grupo (una observación cada uno). La columna de grupos debe repetirse: WT, WT, WT, mutante, mutante…'));
    else {
      const tiny = names.filter(n => cnt[n] < 2);
      if (tiny.length) add('error', L(`Every group needs at least 2 observations. Too few in: ${tiny.slice(0, 6).join(', ')}${tiny.length > 6 ? '…' : ''}.`, `Cada grupo necesita al menos 2 observaciones. Muy pocas en: ${tiny.slice(0, 6).join(', ')}${tiny.length > 6 ? '…' : ''}.`));
      else if (Math.min(...ns) < 5) add('warn', L(`Some groups have fewer than 5 observations (${names.filter(n => cnt[n] < 5).slice(0, 4).join(', ')}): the checks have little power.`, `Algunos grupos tienen menos de 5 observaciones (${names.filter(n => cnt[n] < 5).slice(0, 4).join(', ')}): las comprobaciones tienen poca potencia.`));
      if (Math.max(...ns) > 3 * Math.min(...ns) && !tiny.length) add('info', L(`Very unbalanced groups (from ${Math.min(...ns)} to ${Math.max(...ns)} observations).`, `Grupos muy desbalanceados (de ${Math.min(...ns)} a ${Math.max(...ns)} observaciones).`));
      if (k > 12) add('warn', L(`${k} groups: the plots and the pairwise table will be hard to read.`, `${k} grupos: las gráficas y la tabla de pares serán difíciles de leer.`));
    }
    if (new Set(ds.value).size === 1) add('error', L('All values are identical, so there is no variation to analyse.', 'Todos los valores son idénticos, así que no hay variación que analizar.'));
    else if (layout.mode === 'long' && new Set(ds.value).size <= 3 && ds.n > 12) add('warn', L(`The values take only ${new Set(ds.value).size} different values: this looks like categories, not a measurement.`, `Los valores solo toman ${new Set(ds.value).size} valores distintos: parece categórico, no una medida.`));
    if (ds.factor2) {
      const cells = {}, A = new Set(ds.group), B = new Set(ds.factor2); ds.group.forEach((a, i) => { const c = a + ' | ' + ds.factor2[i]; cells[c] = (cells[c] || 0) + 1; });
      if (B.size < 2) add('error', L('The second factor has only one level.', 'El segundo factor tiene un solo nivel.'));
      else { const missing = []; A.forEach(a => B.forEach(b => { if (!cells[a + ' | ' + b]) missing.push(a + ' | ' + b); }));
        if (missing.length) add('error', L(`Some combinations have no data: ${missing.slice(0, 4).join('; ')}. A two-factor analysis needs every combination.`, `Algunas combinaciones no tienen datos: ${missing.slice(0, 4).join('; ')}. El análisis de dos factores necesita todas las combinaciones.`));
        else if (Math.min(...Object.values(cells)) < 2) add('error', L('Every combination of the two factors needs at least 2 observations.', 'Cada combinación de los dos factores necesita al menos 2 observaciones.')); }
    }
    const lost = (ds.droppedTotal || 0) + (ds.blank || 0), total = lost + ds.n;
    if (lost && lost / total > 0.2) add('warn', L(`${lost} of ${total} cells (${Math.round(100 * lost / total)}%) are empty or not numbers and are ignored. Is this the right column?`, `${lost} de ${total} celdas (${Math.round(100 * lost / total)} %) están vacías o no son números y se ignoran. ¿Es la columna correcta?`));
  } else if (ds && ds.error && !out.some(o => o.level === 'error')) {
    add('error', ({ NEED_TWO_COLUMNS: L('Tick at least two columns.', 'Marca al menos dos columnas.'), NEED_COLUMNS: L('Choose the group and value columns.', 'Elige las columnas de grupos y de valores.'), SAME_COLUMN: L('Group column and value column are the same.', 'La columna de grupos y la de valores son la misma.') })[ds.error] || L('These columns cannot be analysed.', 'Estas columnas no se pueden analizar.'));
  } else if (ds && !ds.error && !ds.n && !out.some(o => o.level === 'error')) add('error', L('No numeric values found in the chosen columns.', 'No hay valores numéricos en las columnas elegidas.'));
  return out;
}
