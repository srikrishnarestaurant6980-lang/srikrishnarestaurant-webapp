export default function LoadingScreen({ title, message }) {
  return (
    <div className="loading-screen" role="status" aria-live="polite" aria-busy="true">
      <div className="loading-card">
        <div className="loading-logo"><img src="/images/icon.jpeg" alt="" /></div>
        <span className="loading-spinner loading-spinner-large" aria-hidden="true" />
        <h1>{title}</h1>
        <p>{message}</p>
        <span className="loading-progress" aria-hidden="true"><span /></span>
      </div>
    </div>
  );
}
