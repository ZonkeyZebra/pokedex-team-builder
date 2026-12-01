import { Link } from "react-router-dom";

export default function HomePage() {
  return (
    <main className="page home-page">
      <section className="welcome">
        <h1>Welcome!</h1>
      </section>
      <section className="destination-grid" aria-label="Choose a destination">
        <Link className="destination-card pokedex-card" to="/pokedex">
          <div className="destination-icon">◎</div>
          <div className="destination-copy">
            <h2>Pokédex</h2>
            <span className="card-link"><span aria-hidden="true">→</span></span>
          </div>
          <div className="card-watermark" aria-hidden="true">◎</div>
        </Link>
        <Link className="destination-card builder-card" to="/team-builder">
          <div className="destination-icon">✳</div>
          <div className="destination-copy">
            <h2>Team builder</h2>
            <span className="card-link"><span aria-hidden="true">→</span></span>
          </div>
          <div className="card-watermark" aria-hidden="true">✳</div>
        </Link>
      </section>
    </main>
  );
}
