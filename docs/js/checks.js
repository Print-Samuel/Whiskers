// Live sanity checks on the chosen columns. level: 'error' blocks the analysis, 'warn' and 'info' do not.
export function validate(info, layout, ds, lang) {
  const es = lang === 'es' || lang === 'ca', L = (a, b, c) => lang === 'es' ? b : lang === 'ca' ? (c ?? b) : a, out = [], add = (level, text) => out.push({ level, text });
  const name = j => info.names[j], col = j => info.cols[j], q = s => (es ? '«' + s + '»' : '“' + s + '”');
  const nRows = info.nRows;
  // header row
  const generic = info.names.filter(n => /^Column \d+$/.test(n)).length, numericHead = info.names.filter(n => n !== '' && !isNaN(Number(String(n).replace(',', '.')))).length;
  if (info.names.length && (generic >= info.names.length / 2 || numericHead >= info.names.length / 2)) add('warn', L('The header row looks like data (numbers or empty names). Check “Header row”.', 'La fila de cabecera parece contener datos (números o nombres vacíos). Revisa «Fila de cabecera».', 'La fila de capçalera sembla contindre dades (números o noms buits). Revisa «Fila de capçalera».'));
  if (nRows < 4) add('error', L('The table has fewer than 4 data rows: there is nothing to compare.', 'La tabla tiene menos de 4 filas de datos: no hay nada que comparar.', 'La taula té menys de 4 files de dades: no hi ha res a comparar.'));

  if (layout.mode === 'batch') {
    const cols = layout.cols || [];
    if (cols.length < 2) add('error', L('Tick at least two measurement columns.', 'Marca al menos dos columnas de medidas.', 'Marca almenys dues columnes de mesures.'));
    if (cols.includes(layout.group)) add('error', L('The group column cannot also be a measurement column.', 'La columna de grupos no puede ser también de medidas.', 'La columna de grups no pot ser també de mesures.'));
    cols.forEach(j => { if (col(j).id) add('warn', L(`${q(name(j))} looks like a replicate number, not a measurement.`, `${q(name(j))} parece el número de réplica, no una medida.`, `${q(name(j))} pareix el número de rèplica, no una mesura.`)); });
    if (cols.length > 60) add('warn', L(`${cols.length} columns will take a while; the first run may need a minute.`, `${cols.length} columnas tardarán un rato; la primera vez puede llevar un minuto.`, `${cols.length} columnes tardaran una estona; la primera vegada pot portar un minut.`));
    if (ds && !ds.error && ds.group && ds.group.length) {
      const cnt = {}; ds.group.forEach(x => cnt[x] = (cnt[x] || 0) + 1); const ks = Object.keys(cnt);
      if (ks.length < 2) add('error', L('There is only 1 group, so there is nothing to compare.', 'Solo hay 1 grupo, así que no hay nada que comparar.', 'Només hi ha 1 grup, així que no hi ha res a comparar.'));
      else if (Math.min(...Object.values(cnt)) < 2) add('error', L('Every group needs at least 2 rows.', 'Cada grupo necesita al menos 2 filas.', 'Cada grup necessita almenys 2 files.'));
      else if (ks.length === ds.group.length) add('error', L('Every row is its own group. The group column should repeat.', 'Cada fila es su propio grupo. La columna de grupos debe repetirse.', 'Cada fila és el seu propi grup. La columna de grups ha de repetir-se.'));
    } else if (ds && ds.error && !out.some(x => x.level === 'error')) add('error', L('Choose the group column and at least two measurement columns.', 'Elige la columna de grupos y al menos dos de medidas.', 'Tria la columna de grups i almenys dues de mesures.'));
    return out;
  }
  if (layout.mode === 'cat') {
    const g = layout.group, o = layout.outcome, c = layout.count;
    if (g === o) add('error', L('Group column and outcome column are the same. Choose different columns.', 'La columna de grupos y la de resultados son la misma. Elige columnas distintas.', 'La columna de grups i la de resultats són la mateixa. Tria columnes diferents.'));
    if (c != null && (c === g || c === o)) add('error', L('The count column must differ from the group and outcome columns.', 'La columna de recuentos debe ser distinta de las de grupo y resultado.', 'La columna de recomptes ha de ser diferent de les de grup i resultat.'));
    if (c != null && col(c) && col(c).kind === 'text') add('error', L(`${q(name(c))} has no numbers, so it cannot hold counts.`, `${q(name(c))} no tiene números, así que no puede contener recuentos.`, `${q(name(c))} no té nombres, així que no pot contindre recomptes.`));
    if (ds && !ds.error && ds.group && ds.group.length) {
      const k = ds.groups.length, m = ds.outcomes.length;
      if (k < 2) add('error', L(`There is only ${k} group, so there is nothing to compare.`, `Solo hay ${k} grupo, así que no hay nada que comparar.`, `Només hi ha ${k} grup, així que no hi ha res a comparar.`));
      if (m < 2) add('error', L('The outcome column has only one category, so there is nothing to compare.', 'La columna de resultados tiene una sola categoría, así que no hay nada que comparar.', 'La columna de resultats té una sola categoria, així que no hi ha res a comparar.'));
      if (m > 8) add('warn', L(`${m} outcome categories: the plots will be hard to read. Is this the right column?`, `${m} categorías de resultado: las gráficas serán difíciles de leer. ¿Es la columna correcta?`, `${m} categories de resultat: les gràfiques seran difícils de llegir. És la columna correcta?`));
      if (k > 12) add('warn', L(`${k} groups: the plots and the pairwise table will be hard to read.`, `${k} grupos: las gráficas y la tabla de pares serán difíciles de leer.`, `${k} grups: les gràfiques i la taula de parells seran difícils de llegir.`));
      if (ds.weight.some(w => !Number.isInteger(w) || w < 0)) add('error', L('Counts must be whole numbers (0 or more).', 'Los recuentos deben ser números enteros (0 o más).', 'Els recomptes han de ser nombres enters (0 o més).'));
      else if (ds.n < 8 && k >= 2 && m >= 2) add('warn', L('Very few observations in total: read the p-values with care.', 'Muy pocas observaciones en total: interpreta los valores p con cautela.', 'Molt poques observacions en total: interpreta els valors p amb cautela.'));
    } else if (ds && !ds.error) add('error', L('No usable rows found in the chosen columns.', 'No hay filas utilizables en las columnas elegidas.', 'No hi ha files utilitzables en les columnes triades.'));
    else if (ds && ds.error && !out.some(x => x.level === 'error')) add('error', L('Choose the group and outcome columns.', 'Elige las columnas de grupo y de resultado.', 'Tria les columnes de grup i de resultat.'));
    return out;
  }
  if (layout.mode === 'none' || !layout.mode) { add('error', L('No numeric column found. Check the header row or the file.', 'No se encuentra ninguna columna numérica. Revisa la fila de cabecera o el archivo.', 'No es troba cap columna numèrica. Revisa la fila de capçalera o l\'arxiu.')); return out; }
  if (layout.mode === 'wide') {
    const cols = layout.cols || [];
    if (cols.length < 2) add('error', L('Tick at least two columns: each one is a group.', 'Marca al menos dos columnas: cada una es un grupo.', 'Marca almenys dues columnes: cadascuna és un grup.'));
    cols.forEach(j => { if (col(j).id) add('warn', L(`${q(name(j))} looks like a replicate number (1, 2, 3…), not a measurement.`, `${q(name(j))} parece el número de réplica (1, 2, 3…), no una medida.`, `${q(name(j))} sembla el número de rèplica (1, 2, 3…), no una mesura.`)); });
  } else {
    const g = layout.group, v = layout.value, f = layout.factor2;
    if (g === v) add('error', L('Group column and value column are the same. Choose different columns.', 'La columna de grupos y la de valores son la misma. Elige columnas distintas.', 'La columna de grups i la de valors són la mateixa. Tria columnes diferents.'));
    if (f != null && f === g) add('error', L('The second factor is the same column as the groups.', 'El segundo factor es la misma columna que los grupos.', 'El segon factor és la mateixa columna que els grups.'));
    if (f != null && f === v) add('error', L('The second factor is the same column as the values.', 'El segundo factor es la misma columna que los valores.', 'El segon factor és la mateixa columna que els valors.'));
    const vc = col(v);
    if (vc && (vc.kind === 'text' || vc.kind === 'empty')) add('error', L(`${q(name(v))} has no numbers, so it cannot be the value column. Pick a column you measured.`, `${q(name(v))} no tiene números, así que no puede ser la columna de valores. Elige una columna que hayas medido.`, `${q(name(v))} no té números, així que no pot ser la columna de valors. Tria una columna que hages mesurat.`));
    else if (vc && vc.kind === 'mixed') add('warn', L(`${q(name(v))} mixes numbers and text (${vc.nText} text cell(s), e.g. “${(vc.bad || [])[0] ?? ''}”). Those cells are ignored.`, `${q(name(v))} mezcla números y texto (${vc.nText} celda(s) de texto, p. ej. «${(vc.bad || [])[0] ?? ''}»). Esas celdas se ignoran.`, `${q(name(v))} barreja números i text (${vc.nText} cel·la(es) de text, p. ex. «${(vc.bad || [])[0] ?? ''}»). Eixes cel·les s'ignoren.`));
    if (vc && vc.id) add('warn', L(`${q(name(v))} looks like a replicate number (1, 2, 3…), not a measurement. If so, the results mean nothing: choose the column you measured.`, `${q(name(v))} parece el número de réplica (1, 2, 3…), no una medida. Si es así, los resultados no significan nada: elige la columna que mediste.`, `${q(name(v))} sembla el número de rèplica (1, 2, 3…), no una mesura. Si és així, els resultats no signifiquen res: tria la columna que vas mesurar.`));
    const gc = col(g);
    if (gc && gc.kind === 'number' && !gc.id) {
      const u = new Set(info.body.map(r => r[g]).filter(x => x !== null && x !== '')).size;
      if (u > 8 && u > nRows / 2) add('warn', L(`${q(name(g))} is numeric with ${u} different values: it looks like a measurement, not a grouping column.`, `${q(name(g))} es numérica con ${u} valores distintos: parece una medida, no una columna de grupos.`, `${q(name(g))} és numèrica amb ${u} valors diferents: sembla una mesura, no una columna de grups.`));
    }
    if (gc && gc.id) add('warn', L(`${q(name(g))} looks like a replicate number: it should not be used to define groups.`, `${q(name(g))} parece el número de réplica: no debería definir grupos.`, `${q(name(g))} sembla el número de rèplica: no hauria de definir grups.`));
    if (f != null) { const fc = col(f); if (fc && fc.kind === 'number') { const u = new Set(info.body.map(r => r[f])).size; if (u > 8) add('warn', L(`${q(name(f))} has ${u} different values: too many levels for a second factor.`, `${q(name(f))} tiene ${u} valores distintos: demasiados niveles para un segundo factor.`, `${q(name(f))} té ${u} valors diferents: massa nivells per a un segon factor.`)); } }
  }
  if (ds && !ds.error && ds.n) {
    const cnt = {}; ds.group.forEach(x => cnt[x] = (cnt[x] || 0) + 1);
    const names = Object.keys(cnt), ns = names.map(n => cnt[n]), k = names.length;
    if (k < 2) add('error', L(`There is only ${k} group, so there is nothing to compare. Check the group column.`, `Solo hay ${k} grupo, así que no hay nada que comparar. Revisa la columna de grupos.`, `Només hi ha ${k} grup, així que no hi ha res a comparar. Revisa la columna de grups.`));
    else if (k === ds.n) add('error', L('Every row is its own group (one observation each). The group column should repeat: WT, WT, WT, mutant, mutant…', 'Cada fila es su propio grupo (una observación cada uno). La columna de grupos debe repetirse: WT, WT, WT, mutante, mutante…', 'Cada fila és el seu propi grup (una observació cadascun). La columna de grups ha de repetir-se: WT, WT, WT, mutant, mutant…'));
    else {
      const tiny = names.filter(n => cnt[n] < 2);
      if (tiny.length) add('error', L(`Every group needs at least 2 observations. Too few in: ${tiny.slice(0, 6).join(', ')}${tiny.length > 6 ? '…' : ''}.`, `Cada grupo necesita al menos 2 observaciones. Muy pocas en: ${tiny.slice(0, 6).join(', ')}${tiny.length > 6 ? '…' : ''}.`, `Cada grup necessita almenys 2 observacions. Massa poques en: ${tiny.slice(0, 6).join(', ')}${tiny.length > 6 ? '…' : ''}.`));
      else if (Math.min(...ns) < 5) add('warn', L(`Some groups have fewer than 5 observations (${names.filter(n => cnt[n] < 5).slice(0, 4).join(', ')}): the checks have little power.`, `Algunos grupos tienen menos de 5 observaciones (${names.filter(n => cnt[n] < 5).slice(0, 4).join(', ')}): las comprobaciones tienen poca potencia.`, `Alguns grups tenen menys de 5 observacions (${names.filter(n => cnt[n] < 5).slice(0, 4).join(', ')}): les comprovacions tenen poca potència.`));
      if (Math.max(...ns) > 3 * Math.min(...ns) && !tiny.length) add('info', L(`Very unbalanced groups (from ${Math.min(...ns)} to ${Math.max(...ns)} observations).`, `Grupos muy desbalanceados (de ${Math.min(...ns)} a ${Math.max(...ns)} observaciones).`, `Grups molt desbalancejats (de ${Math.min(...ns)} a ${Math.max(...ns)} observacions).`));
      if (k > 12) add('warn', L(`${k} groups: the plots and the pairwise table will be hard to read.`, `${k} grupos: las gráficas y la tabla de pares serán difíciles de leer.`, `${k} grups: les gràfiques i la taula de parells seran difícils de llegir.`));
    }
    if (new Set(ds.value).size === 1) add('error', L('All values are identical, so there is no variation to analyse.', 'Todos los valores son idénticos, así que no hay variación que analizar.', 'Tots els valors són idèntics, així que no hi ha variació que analitzar.'));
    else if (layout.mode === 'long' && new Set(ds.value).size <= 3 && ds.n > 12) add('warn', L(`The values take only ${new Set(ds.value).size} different values: this looks like categories, not a measurement.`, `Los valores solo toman ${new Set(ds.value).size} valores distintos: parece categórico, no una medida.`, `Els valors només prenen ${new Set(ds.value).size} valors diferents: sembla categòric, no una mesura.`));
    if (ds.factor2) {
      const cells = {}, A = new Set(ds.group), B = new Set(ds.factor2); ds.group.forEach((a, i) => { const c = a + ' | ' + ds.factor2[i]; cells[c] = (cells[c] || 0) + 1; });
      if (B.size < 2) add('error', L('The second factor has only one level.', 'El segundo factor tiene un solo nivel.', 'El segon factor només té un nivell.'));
      else { const missing = []; A.forEach(a => B.forEach(b => { if (!cells[a + ' | ' + b]) missing.push(a + ' | ' + b); }));
        if (missing.length) add('error', L(`Some combinations have no data: ${missing.slice(0, 4).join('; ')}. A two-factor analysis needs every combination.`, `Algunas combinaciones no tienen datos: ${missing.slice(0, 4).join('; ')}. El análisis de dos factores necesita todas las combinaciones.`, `Algunes combinacions no tenen dades: ${missing.slice(0, 4).join('; ')}. L'anàlisi de dos factors necessita totes les combinacions.`));
        else if (Math.min(...Object.values(cells)) < 2) add('error', L('Every combination of the two factors needs at least 2 observations.', 'Cada combinación de los dos factores necesita al menos 2 observaciones.', 'Cada combinació dels dos factors necessita almenys 2 observacions.')); }
    }
    if (ds.id) {
      const seen = new Set(), dup = []; ds.group.forEach((gname, i) => { const key = ds.id[i] + '\u0001' + gname; if (seen.has(key)) dup.push(ds.id[i]); seen.add(key); });
      const byId = {}; ds.id.forEach((x, i) => (byId[x] = byId[x] || new Set()).add(ds.group[i])); const kc = new Set(ds.group).size, complete = Object.values(byId).filter(sx => sx.size === kc).length, nsub = Object.keys(byId).length;
      if (dup.length) add('error', L(`Subject ${q(dup[0])} appears more than once in the same condition: each subject needs exactly one value per condition.`, `El sujeto ${q(dup[0])} aparece más de una vez en la misma condición: cada sujeto necesita exactamente un valor por condición.`, `El subjecte ${q(dup[0])} apareix més d'una vegada en la mateixa condició: cada subjecte necessita exactament un valor per condició.`));
      else if (complete < 3) add('error', L(`Only ${complete} subject(s) have a value in every condition; at least 3 are needed for a paired analysis.`, `Solo ${complete} sujeto(s) tienen valor en todas las condiciones; hacen falta al menos 3 para un análisis pareado.`, `Només ${complete} subjecte(s) tenen valor en totes les condicions; calen almenys 3 per a una anàlisi aparellada.`));
      else if (complete < nsub) add('warn', L(`${nsub - complete} of ${nsub} subjects miss a value in some condition and are left out of the paired analysis.`, `${nsub - complete} de ${nsub} sujetos no tienen valor en alguna condición y se quedan fuera del análisis pareado.`, `${nsub - complete} de ${nsub} subjectes no tenen valor en alguna condició i es queden fora de l'anàlisi aparellada.`));
      else if (complete < 6) add('warn', L('Fewer than 6 subjects: the checks have little power.', 'Menos de 6 sujetos: las comprobaciones tienen poca potencia.', 'Menys de 6 subjectes: les comprovacions tenen poca potència.'));
    }
    const lost = (ds.droppedTotal || 0) + (ds.blank || 0), total = lost + ds.n;
    if (lost && lost / total > 0.2) add('warn', L(`${lost} of ${total} cells (${Math.round(100 * lost / total)}%) are empty or not numbers and are ignored. Is this the right column?`, `${lost} de ${total} celdas (${Math.round(100 * lost / total)} %) están vacías o no son números y se ignoran. ¿Es la columna correcta?`, `${lost} de ${total} cel·les (${Math.round(100 * lost / total)} %) estan buides o no són números i s'ignoren. És la columna correcta?`));
  } else if (ds && ds.error && !out.some(o => o.level === 'error')) {
    add('error', ({ NEED_TWO_COLUMNS: L('Tick at least two columns.', 'Marca al menos dos columnas.', 'Marca almenys dues columnes.'), NEED_COLUMNS: L('Choose the group and value columns.', 'Elige las columnas de grupos y de valores.', 'Tria les columnes de grups i de valors.'), SAME_COLUMN: L('Group column and value column are the same.', 'La columna de grupos y la de valores son la misma.', 'La columna de grups i la de valors són la mateixa.') })[ds.error] || L('These columns cannot be analysed.', 'Estas columnas no se pueden analizar.', 'Aquestes columnes no es poden analitzar.'));
  } else if (ds && !ds.error && !ds.n && !out.some(o => o.level === 'error')) add('error', L('No numeric values found in the chosen columns.', 'No hay valores numéricos en las columnas elegidas.', 'No hi ha valors numèrics en les columnes triades.'));
  return out;
}
