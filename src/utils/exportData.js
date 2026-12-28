// CSV Export utilities for FinTrack.
// Runs 100% client-side without modifying or deleting any existing data.

function getTodayStamp() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// Escapes commas, double quotes, and newlines per RFC 4180
export function escapeCsvCell(value) {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildTransactionsCsv(transactions) {
  const headers = [
    'Date',
    'Description',
    'Type',
    'Category',
    'Amount (INR)',
    'Payment Method',
    'Status',
  ];

  const rows = transactions.map((tx) => [
    escapeCsvCell(tx.date),
    escapeCsvCell(tx.title),
    escapeCsvCell(tx.type === 'income' ? 'Income' : 'Expense'),
    escapeCsvCell(tx.category),
    escapeCsvCell(tx.amount),
    escapeCsvCell(tx.paymentMethod),
    escapeCsvCell(tx.status || 'Completed'),
  ]);

  // UTF-8 BOM (\uFEFF) ensures Excel opens UTF-8 characters (including ₹) cleanly
  return `\uFEFF${[headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.join(','))].join('\r\n')}`;
}

function triggerFileDownload(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportTransactionsCsv(transactions, scopeLabel = 'all') {
  const csvContent = buildTransactionsCsv(transactions);
  const stamp = getTodayStamp();
  const safeScope = scopeLabel.toLowerCase().replace(/[^a-z0-9-]+/g, '-');
  const filename = `fintrack-transactions-${safeScope}-${stamp}.csv`;
  triggerFileDownload(csvContent, filename, 'text/csv;charset=utf-8;');
  return filename;
}
