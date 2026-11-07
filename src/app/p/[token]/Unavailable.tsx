import Link from "next/link";

export function Unavailable() {
  return <main className="parent-shell"><div className="parent-card parent-empty">
    <h1>This link is not available</h1>
    <p>It may have expired or been replaced. You can look up your invoices and receipts again with your mobile number and a student ID.</p>
    <p style={{ marginTop: 16 }}><Link className="ops-button-primary" href="/parents">Look up again</Link></p>
  </div></main>;
}
