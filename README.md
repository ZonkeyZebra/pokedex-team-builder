# Pokédex & Team Builder

A public web app for browsing every Pokémon across all generations and building competitive teams. Pick a team of six, customize natures, EVs/IVs, items, and moves, then see how well it covers the type chart, what it is weak to, and how fast it is. Teams are saved to a cloud database, so they are still there when you come back.

> **Status:** database schema and seed pipeline are done. The frontend includes email/password authentication, the Pokédex, a team builder with saved sets and analysis, and type-chart and damage tools. See the [roadmap](#roadmap).

---

## Features

### Pokédex (all generations)
- Search and filter by name, type, and generation
- Detail pages: normal and shiny artwork/sprites, description, species data, types, abilities, base stats, evolution chains, and alternate forms
- Defensive and offensive type-effectiveness matchups
- Learnsets with a **generation/game selector** (level-up, TM, egg, and tutor moves)
- Locations (where to find it) per game

### Team builder
- Six slots per team, with any number of saved teams
- Per Pokémon: nickname, level, nature, ability, held item, EVs, IVs, and four moves
- Click an open slot to add a Pokémon there; drag-and-drop or use the slot selector to move/swap team members
- Live final-stat calculation as you edit
- **Move picker filtered by generation:** only moves the Pokémon can learn in the selected generation are offered
- Showdown-style text import/export

### Team analysis
- **Type coverage:** which types your moves hit super-effectively
- **Weaknesses:** shared weaknesses and resistances across the team
- **Speed chart:** your team's final Speed stats side by side
- **"Team loses to" view:** threat types that hit multiple members super-effectively

### Tools
- **Interactive type chart:** click an attacking or defending type to see every matchup
- **Damage calculator:** standard damage formula with STAB, type effectiveness, critical hits, and the 85–100% roll range

### Saved data
- Teams, favorites, and settings (such as default generation) stored per user
- Email/password accounts with confirmation and password recovery; saved teams are tied to the user's account
- Account settings with sign out, account deletion, and four browser-saved color themes

---

## Scope decisions

| Area | Rules used | Why |
|------|-----------|-----|
| Pokédex data | All generations | Browsing is just more rows, so it is cheap |
| Move picker | Learnsets for the selected generation | Stored per generation, which keeps the database small |
| Stat calculation | Modern formula (Gen 3+) | One formula to implement and test |
| Type chart and analysis | Modern 18-type chart (Gen 6+, includes Fairy) | Matches what players use today |
| Damage calculator | Standard formula, no abilities/items/weather in v1 | Those interactions multiply edge cases quickly |

**Not in scope (stretch goals):** full team-vs-team battle simulation, pre-Gen 3 stat systems (DVs/Stat Exp), historical type charts, event-move and transfer legality rules.

---

## Architecture

### System overview

```mermaid
flowchart LR
    subgraph Client["Browser: single-page app"]
        UI["Pages: Pokédex, Team Builder, Battle Tools"]
        LOGIC["Pure calculation modules: stats, type matchups, coverage, damage"]
        UI --> LOGIC
    end

    subgraph Supabase["Supabase"]
        AUTH["Auth: email/password"]
        API["Auto-generated REST API"]
        DB[("Postgres with Row Level Security")]
        API --> DB
        AUTH -. "JWT identifies the user for RLS" .-> DB
    end

    SPRITES["PokeAPI sprites repo on GitHub"]

    UI -- "sign in" --> AUTH
    UI -- "queries via supabase-js" --> API
    UI -- "sprite and artwork URLs" --> SPRITES
```

All calculations (final stats, coverage, weaknesses, speed, damage) run in the browser from data already loaded, so editing a team feels instant and the database only stores what the user chose.

### Data pipeline

```mermaid
flowchart LR
    CSV["PokeAPI CSV data dump on GitHub"] --> SEED["seed_pokedex.py: clean text, collapse learnsets per generation, fold encounters"]
    SEED -- "bulk COPY as the postgres role, bypasses RLS" --> REF[("Reference tables in Supabase Postgres")]
```

The seed runs once. Reference data is read-only to the app afterward.

### Building and saving a team

```mermaid
sequenceDiagram
    actor U as Visitor
    participant App as React app
    participant Auth as Supabase Auth
    participant DB as Postgres with RLS

    U->>App: Sign up or enter email and password
    App->>Auth: Create account or authenticate
    Auth-->>U: Email confirmation (if enabled)
    Auth-->>App: Session with JWT
    App->>DB: Load Pokémon, moves, types, natures, items
    DB-->>App: Public read-only reference data
    U->>App: Pick Pokémon, nature, EVs, moves
    App->>App: Compute stats, coverage, weaknesses, damage locally
    U->>App: Save team
    App->>DB: Insert team, team_member, team_member_move
    DB-->>App: Accepted only if the row belongs to this user
```

### Database model

```mermaid
erDiagram
    VERSION_GROUP ||--o{ ENCOUNTER : "game of"
    TYPE ||--o{ TYPE_EFFECTIVENESS : attacks
    TYPE ||--o{ TYPE_EFFECTIVENESS : defends
    TYPE ||--o{ POKEMON_TYPE : classifies
    TYPE ||--o{ MOVE : "type of"
    POKEMON ||--o{ POKEMON_TYPE : has
    POKEMON ||--o{ POKEMON_ABILITY : has
    ABILITY ||--o{ POKEMON_ABILITY : "granted by"
    POKEMON ||--o{ POKEMON_MOVE : learns
    MOVE ||--o{ POKEMON_MOVE : "learned by"
    POKEMON ||--o{ ENCOUNTER : "found in"

    AUTH_USER ||--o{ TEAM : owns
    TEAM ||--o{ TEAM_MEMBER : contains
    POKEMON ||--o{ TEAM_MEMBER : "used as"
    NATURE ||--o{ TEAM_MEMBER : applies
    ABILITY ||--o{ TEAM_MEMBER : "chosen ability"
    ITEM ||--o{ TEAM_MEMBER : holds
    TEAM_MEMBER ||--o{ TEAM_MEMBER_MOVE : knows
    MOVE ||--o{ TEAM_MEMBER_MOVE : selected
    AUTH_USER ||--o{ FAVORITE_POKEMON : saves
    POKEMON ||--o{ FAVORITE_POKEMON : "saved as"
    AUTH_USER ||--o{ SETTING : configures

    POKEMON {
        int id PK
        int dex_number
        string name
        boolean is_default
        int generation
        int base_stats "six base stat columns"
    }
    MOVE {
        int id PK
        string name
        string damage_class
        int power
        int accuracy
    }
    POKEMON_MOVE {
        int pokemon_id FK
        int move_id FK
        int generation
        string learn_method
    }
    TEAM {
        bigint id PK
        uuid user_id FK
        string name
        int generation "move picker generation"
    }
    TEAM_MEMBER {
        bigint id PK
        bigint team_id FK
        int slot "1 to 6"
        int level
        int evs "six EV columns, 510 total cap"
        int ivs "six IV columns"
    }
```

Two groups of tables:
- **Reference data** (seeded once, public read-only): `version_group`, `type`, `type_effectiveness`, `pokemon`, `pokemon_type`, `ability`, `pokemon_ability`, `move`, `pokemon_move`, `encounter`, `nature`, `item`
- **User data** (read/write, owned by one user): `team`, `team_member`, `team_member_move`, `favorite_pokemon`, `setting`

### Security model

Row Level Security is enabled on every table:
- Reference tables allow `SELECT` for everyone and have no write policies, so only the seed script (which connects as the database owner) can change them.
- User tables only allow a user to see and edit rows they own. Team members and their moves inherit ownership through the parent team.
- EV and IV limits (252 per stat, 510 total, IVs 0–31) are `CHECK` constraints, so the database rejects invalid builds even if the UI has a bug.

Existing databases must apply [`db/migrations/20261123_team_slot_swap.sql`](./db/migrations/20261123_team_slot_swap.sql) to enable atomic swaps between occupied slots. Fresh installs include the same function and deferrable slot constraint in `db/schema_postgres.sql`.

---

## Rules implemented

**Final stats (Gen 3+):**

```
HP    = floor((2*Base + IV + floor(EV/4)) * Level / 100) + Level + 10
Other = floor((floor((2*Base + IV + floor(EV/4)) * Level / 100) + 5) * NatureMultiplier)
```

`NatureMultiplier` is 1.1 for the boosted stat, 0.9 for the lowered stat, and 1.0 otherwise.

**Damage (v1):**

```
Base   = floor(floor(floor(2*Level/5 + 2) * Power * Attack / Defense) / 50) + 2
Damage = floor(Base * Random(0.85 to 1.00) * STAB * TypeEffectiveness * Crit)
```

STAB is 1.5 and a critical hit is 1.5. Abilities, items, weather, and terrain are out of scope for v1.

---

## Tech stack

| Layer | Choice |
|-------|--------|
| Database | Postgres on Supabase (free tier) |
| Auth | Supabase Auth with email/password, confirmation, and recovery |
| API | Supabase auto-generated REST API via `supabase-js` |
| Frontend | React + Vite |
| Hosting | GitHub Pages with GitHub Actions |
| Data source | PokeAPI CSV dump and sprite repository |
| Seeding | Python 3 with `psycopg` |

### Account deletion

Deploy the authenticated Supabase Edge Function so users can delete their own accounts:

```powershell
supabase functions deploy delete-account
```

The function verifies the signed-in user's access token before using the server-side service role to delete that user. Keep the service role key in Supabase's Edge Function environment; it must never be added to the frontend.

### Form-specific Pokédex descriptions

PokeAPI's `pokemon_species_flavor_text.csv` contains descriptions per species, not per form. Since regular and Alolan Ninetales share a species, the default seed data uses the same species description for both.

Get information from script with the following commands:
```powershell
python list_alternate_forms.py                     # summary + full table
python list_alternate_forms.py --summary           # category counts only
python list_alternate_forms.py --category alolan   # one category
python list_alternate_forms.py --species raichu    # one species
python list_alternate_forms.py --csv forms.csv     # also export to CSV
```

To provide an independently curated description for a form, add its PokeAPI Pokémon resource ID and description to `data/pokemon_form_descriptions.csv`:

```csv
pokemon_id,description
<form-pokemon-id>,"Your approved form-specific description."
```

Find a form's ID in Supabase with:

```sql
SELECT id, name, form_name
FROM pokemon
WHERE name ILIKE '%ninetales%'
ORDER BY id;
```

The override applies only to that Pokémon/form ID; other forms continue to use the species flavor text. To update descriptions in an already seeded database without resetting teams or other data, set `DATABASE_URL` and run:

```powershell
.\.venv\Scripts\python.exe scripts\seed_pokedex.py --update-form-descriptions
```

For a fresh seed, the same CSV overrides are applied automatically. Use descriptions you have permission to reproduce; PokeAPI does not supply separate form descriptions.


---

## Repository layout

```
.
├── db/
│   ├── schema_postgres.sql      # tables, constraints, RLS policies
│   └── migrations/              # incremental database changes
├── data/
│   └── pokemon_form_descriptions.csv # optional curated form-specific flavor text
├── scripts/
│   └── seed_pokedex.py          # PokeAPI CSV -> Supabase Postgres
├── src/
│   ├── lib/                     # Supabase client, auth, formatting
│   └── pages/                   # Sign-in, home, Pokédex, Team Builder, battle tools
├── supabase/
│   └── functions/delete-account/ # Authenticated account deletion
└── README.md
```

---

## Roadmap

Estimated hours for the 30–40 hour project budget:

| Milestone | Est. hours | Status |
|-----------|-----------:|--------|
| Database schema, RLS, seed pipeline | — | Done |
| Frontend foundation, email/password auth, home, starter pages | — | Done |
| Pokédex list and detail pages (all generations) | 5–7 | Done |
| Basic team builder with live stats | 6–8 | Done |
| Saved teams, Showdown import/export | 3–4 | Done |
| Interactive type chart | 2–3 | Done |
| Team analysis: coverage, weaknesses, speed chart | 4–6 | Done |
| "Team loses to" threat view | 3–5 | Done |
| Damage calculator | 4–6 | Done |
| Generation selector for learnsets and locations | 4–6 | Done |
| Stretch: team-vs-team matchup, natural-language search | — | Done |

---

## Course requirements

| Requirement | How this project meets it |
|-------------|---------------------------|
| Something genuinely interesting | A Pokémon reference and team-building tool |
| Reads and writes data | Reads the Pokédex from Postgres; writes teams, favorites, and settings per user |
| Uses AI to build something better than alone | AI assisted with schema design, the seed pipeline, and testing *(add more detail as the build continues)* |
| 30–40 hours | See the roadmap estimates above |

---

## Credits

Pokémon data and sprites come from [PokeAPI](https://pokeapi.co/). This is a non-commercial fan project for a class and is not affiliated with Nintendo, Game Freak, or The Pokémon Company. Pokémon and all related names are trademarks of their respective owners.
