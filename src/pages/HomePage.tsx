import { Link } from "react-router-dom";
import pokeballTrioIcon from "../../imgs/pokeball_trio_icon.png";
import pokedexIcon from "../../imgs/pokedex_icon.png";

export default function HomePage() {
  return (
    <main className="page home-page">
      <section className="welcome">
        <h1>Welcome!</h1>
      </section>
      <section className="destination-grid" aria-label="Choose a destination">
        <Link className="destination-card pokedex-card" to="/pokedex">
          <div className="destination-icon">
            <img className="destination-icon-image" src={pokedexIcon} alt="" />
          </div>
          <div className="destination-copy">
            <h2>Pokédex</h2>
          </div>
        </Link>
        <Link className="destination-card builder-card" to="/team-builder">
          <div className="destination-icon">
            <img className="destination-icon-image" src={pokeballTrioIcon} alt="" />
          </div>
          <div className="destination-copy">
            <h2>Team builder</h2>
          </div>
        </Link>
      </section>
    </main>
  );
}
