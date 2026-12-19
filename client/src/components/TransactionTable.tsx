import { useState, type FormEvent } from "react";
import type { Transaction } from "../api/client";
import { money } from "../format";

export function TransactionTable({ items, onAdd, onDelete }: {
  items: Transaction[];
  onAdd: (t: { date: string; merchant: string; amount: number }) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
}) {
  const [merchant, setMerchant] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    await onAdd({ date, merchant, amount: Number(amount) });
    setMerchant("");
    setAmount("");
  };

  return (
    <>
      <form className="add-tx" onSubmit={submit}>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        <input placeholder="Merchant (e.g. Trader Joe's)" value={merchant} onChange={(e) => setMerchant(e.target.value)} required />
        <input placeholder="Amount" type="number" step="0.01" min="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} required />
        <button className="btn primary">Add</button>
      </form>
      <p className="muted small">Category is assigned automatically by the PyTorch classifier.</p>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Date</th><th>Merchant</th><th>Category</th><th>Account</th><th className="num">Amount</th><th /></tr></thead>
          <tbody>
            {items.map((t) => (
              <tr key={t.id}>
                <td className="tabular">{t.date}</td>
                <td>{t.merchant}</td>
                <td><span className="pill">{t.category ?? "—"}</span></td>
                <td className="muted">{t.account}</td>
                <td className="num tabular">{money(t.amount, 2)}</td>
                <td><button className="btn icon" onClick={() => onDelete(t.id)} aria-label={`Delete ${t.merchant}`}>×</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
