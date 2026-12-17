const scoreFormat = new Intl.NumberFormat("fr-FR");

export default function createScoreTable(scores) {
  if (!scores.length) {
    const message = document.createElement("p");
    message.textContent = "Aucun score enregistré.";
    return message;
  }

  const table = document.createElement("table");
  table.className = "score-table";
  table.innerHTML = `
    <thead><tr><th scope="col">Place</th><th scope="col">Pseudo</th><th scope="col">Score (pts)</th></tr></thead>
    <tbody></tbody>`;
  const rows = table.tBodies[0];
  for (const [index, { username, value }] of scores.entries()) {
    const row = rows.insertRow();
    row.innerHTML = '<th scope="row"></th><td></td><td></td>';
    row.cells[0].textContent = String(index + 1).padStart(2, "0");
    row.cells[1].textContent = username;
    row.cells[2].textContent = scoreFormat.format(value);
  }
  return table;
}
