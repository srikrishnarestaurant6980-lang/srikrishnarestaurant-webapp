const money = (value) => `₹${Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const shortDate = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short' });

function ReportCard({ title, report }) {
  return <article className="report-card">
    <small>{title}</small>
    <b>{report?.orders || 0} orders</b>
    <strong>{money(report?.sales)}</strong>
    <span>{report?.cancelled || 0} cancelled · average {money(report?.averageOrder)}</span>
    <small>{report?.startDay} to {report?.endDay}</small>
  </article>;
}

export default function ReportsPage({ reports }) {
  const week = reports?.weeklyTrend || [];
  const maxSales = Math.max(1, ...week.map((day) => Number(day.sales || 0)));
  return <section className="reports-page">
    <div className="orders-page-header">
      <div><h1>Reports &amp; analytics</h1><p>Sales exclude cancelled orders. Dates and weekly totals use India Standard Time.</p></div>
    </div>
    <div className="reports-grid">
      <ReportCard title="Today" report={reports?.today} />
      <ReportCard title="This week" report={reports?.week} />
      <ReportCard title="This month" report={reports?.month} />
    </div>
    <div className="report-detail-grid">
      <section className="panel report-panel">
        <h2>This week by day</h2>
        <div className="report-bars">{week.map((day) => <div className="report-bar-row" key={day.dayKey}>
          <span>{shortDate.format(new Date(`${day.dayKey}T12:00:00+05:30`))}</span>
          <div className="report-bar-track"><i style={{ width: `${Math.max(day.sales ? 4 : 0, Math.round(day.sales / maxSales * 100))}%` }} /></div>
          <strong>{money(day.sales)}</strong>
          <small>{day.orders} orders</small>
        </div>)}</div>
      </section>
      <section className="panel report-panel">
        <h2>Top items this month</h2>
        {reports?.topFoods?.length ? <ol className="report-top-items">{reports.topFoods.map((food) => <li key={food.name}>
          <span><b>{food.name}</b><small>{food.qty} sold</small></span><strong>{money(food.sales)}</strong>
        </li>)}</ol> : <p className="empty-state">No completed orders this month yet.</p>}
      </section>
    </div>
  </section>;
}
