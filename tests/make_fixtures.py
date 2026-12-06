# Builds small, synthetic Excel files that look like real lab sheets (no real data). Run: python3 tests/make_fixtures.py
import openpyxl, random
random.seed(7)
def n(mu, sd, k): return [round(random.gauss(mu, sd), 2) for _ in range(k)]

# 1) wide: one column per genotype, title rows above the header, blanks, a text cell, a second sheet
wb = openpyxl.Workbook(); ws = wb.active; ws.title = "Datos"
ws["A1"] = "Experimento 1 - longitud de raiz (mm)"; ws["A2"] = None
ws.append([]) if False else None
rows = [["WT", "mutA", "mutB"]]
wt, ma, mb = n(24, 2, 8), n(18, 2, 8), n(23, 2, 7)
for i in range(8): rows.append([wt[i], ma[i], mb[i] if i < 7 else None])
rows[3][1] = "n/d"                       # text where a number should be
for r_i, r in enumerate(rows): 
    for c_i, v in enumerate(r): ws.cell(row=3 + r_i, column=1 + c_i, value=v)
wb.create_sheet("Notas")["A1"] = "esto no son datos"
wb.save("tests/fixtures/wide.xlsx")

# 2) long: group, second factor, value; numbers stored as TEXT with decimal comma in one column
wb = openpyxl.Workbook(); ws = wb.active; ws.title = "Hoja1"
ws.append(["Genotipo", "Tratamiento", "Altura (cm)", "Peso"])
for g, mu in (("Col-0", 10), ("mut1", 7)):
    for t, d in (("Control", 0), ("ABA", -2)):
        for v in n(mu + d, 1, 5): ws.append([g, t, v, f"{v/3:.2f}".replace(".", ",")])
wb.save("tests/fixtures/long.xlsx")

# 3) csv with ';' and decimal commas (Spanish Excel export) and quoted text
open("tests/fixtures/es.csv", "w", encoding="utf-8").write('Grupo;Valor\nControl;"1,5"\nControl;1,7\nControl;1,6\nTrat;2,4\nTrat;2,6\nTrat;"2,5"\n')
# 4) tsv as pasted from Excel
open("tests/fixtures/paste.tsv", "w", encoding="utf-8").write("A\tB\tC\n1.2\t2.2\t3.1\n1.4\t2.5\t3.3\n1.1\t2.1\t\n")
print("fixtures written")
