# Pokédex & Team Builder

A Pokémon reference and team-building web app.
Authenticated users can browse Pokémon from Generations 1–9, inspect forms and
learnsets, save favorites, build teams of up to six Pokémon, customize their sets,
analyze defensive matchups and move coverage, compare teams, and estimate damage.

The app is deployed at:

**https://zonkeyzebra.github.io/pokedex-team-builder/**

## Current features

### Authentication and account management
- Email/password sign-up and sign-in
- Email confirmation, password recovery, and password reset
- Session-aware protected routes
- Sign-out
- Confirmed account deletion through an authenticated Supabase Edge Function

### Pokédex
- Paginated browsing for Pokémon rows across Generations 1–9
- Search by name or National Pokédex number
- Generation filtering
- Per-user favorite Pokémon
- Normal and shiny artwork/sprite views
- Species descriptions, classifications, capture and reproduction data
- Base stats and total
- Abilities and hidden-ability information
- Defensive and offensive type-effectiveness summaries
- Evolution chains, including alternate-form information
- Alternate forms where present in the seed
- Generation and learn-method filtering for moves
- Wild encounter locations with game, method, level range, and chance

### Team builder
- Multiple saved teams per account
- Teams of up to six Pokémon
- Move between slots or swap occupied slots
- Nickname, level, nature, ability, held item, EVs, and IVs
- Up to four moves per Pokémon
- Live final-stat calculations using modern Generation 3+ formulas
- A move picker filtered by the team's selected generation
- Automatic removal of moves that become unavailable after changing generations
- Showdown-style text import and export
- Team analysis for:
  - Move coverage
  - Defensive weaknesses and resistances
  - Pokémon threatened by multiple attacking types
  - Final Speed rankings
  - Team stat averages and Base Stat Totals
  - Side-by-side team comparisons

### Battle tools
- Interactive 18-type chart in attacking or defending mode
- Dual-type defensive lookups
- Damage estimate using level, power, attack, defense, STAB, effectiveness,
  critical hits, and a standard 85–100% damage range
- Clear generation-appropriate scope: items, abilities, weather, and terrain are
  excluded

### Gym leaders
- Browse gym leaders and trial captains from the included main-series and
  Sun/Moon-format game data
- Filter leaders by game and expand each leader to view their team, levels,
  moves, starter variants, Pokémon links, and type
- Optionally compare a saved team against a leader:
  - Identify saved Pokémon whose attacking moves are super effective against
    each opponent Pokémon
  - Identify saved Pokémon weak to each opponent's damaging moves
- Comparisons use saved attacking moves and the app's modern 18-type chart;
  levels, abilities, held items, weather, and terrain are not considered
- Gym leader data is sourced from
  [`domtronn/nuzlocke.data`](https://github.com/domtronn/nuzlocke.data) through
  `scripts/build_gym_leaders.py`

### Settings
- Four local color themes:
  - Poké Ball
  - Ocean
  - Forest
  - Lavender
- Theme preference saved per account in browser local storage
- Account deletion flow

## Scope and rules

| Area | Implemented behavior |
| --- | --- |
| Pokémon generations | References Generations 1–9 |
| Stat formula | Modern Generation 3+ formula |
| Type chart | Modern 18-type chart, including Fairy |
| Team-size limit | Six Pokémon, four moves per Pokémon |
| EV limit | 510 EV points total; 252 EV points per stat |
| IV limit | 0–31 per stat |
| Level limit | 1–100 |
| Data writes | Saved teams, team members, moves, favorites, and settings |
| Historical charts | Not implemented; the app uses the modern chart consistently |
| Battle simulation | Not implemented; the app provides tools and analysis, not an engine |

## Architecture

### System overview

```mermaid
flowchart LR
    subgraph Browser["Browser SPA"]
        Routes["React Router pages"]
        Auth["Auth provider"]
        Logic["Stats, coverage, matchup, and damage calculations"]
        Routes --> Logic
        Auth --> Routes
    end

    subgraph Supabase["Supabase"]
        SupabaseAuth["Email/password Auth"]
        Rest["Generated REST API"]
        Postgres[("Postgres")]
        RLS["Row Level Security"]
        Rest --> RLS --> Postgres
        SupabaseAuth -. "JWT" .-> RLS
    end

    Browser -- "supabase-js" --> Rest
    Browser -- "sign in / account recovery" --> SupabaseAuth
    Browser -- "PokeAPI sprite and artwork URLs" --> Assets["PokeAPI sprites repository"]
```

Reference Pokémon, move, learnset, encounter, type, nature, item, and evolution
data is loaded from Postgres by the browser. Expensive derived calculations run
locally from the loaded values, keeping team editing responsive.

### Data pipeline

```mermaid
flowchart LR
    PokeCsv["PokeAPI CSV dump"] --> Seed["seed_pokedex.py"]
    BulbaApi["Bulbapedia MediaWiki API"] --> Form["fetch_form_descriptions.py"]
    Form --> Csv["Curated form-description CSV"]
    Csv -->|"optional form overrides"| Seed
    Nuzlocke["domtronn/nuzlocke.data"] --> GymBuild["build_gym_leaders.py"]
    GymBuild --> GymJson["Gym leader JSON"]
    Seed -->|"psycopg; database-owner connection"| Reference[("Public reference tables")]
    Reference -->|"public read policies"| Frontend["React app"]
    Migration["Postgres migration / schema"] --> RLS["Reference and user RLS policies"]
    RLS --> Reference
```

The seed script runs locally. It is not part of the deployed static frontend.
Reference rows are public read-only to the API; authenticated user-owned tables
apply Row Level Security.

### Building and saving a team

```mermaid
sequenceDiagram
    actor Trainer as User
    participant App as React app
    participant Auth as Supabase Auth
    participant DB as Postgres

    Trainer->>App: Sign in or recover an account
    App->>Auth: Authenticate with email and password
    Auth-->>App: Session and JWT
    App->>DB: Load public reference data
    DB-->>App: Pokémon, moves, types, natures, abilities, items
    Trainer->>App: Create or select a team
    App->>DB: Insert or update the owned team
    Trainer->>App: Add Pokémon and edit set fields
    App->>DB: Save team member and move rows
    DB-->>App: Result controlled by ownership RLS
    App->>App: Compute stats and team analysis locally
```

### Database model

```mermaid
erDiagram
    VERSION_GROUP ||--o{ ENCOUNTER : has
    POKEMON ||--o{ POKEMON_TYPE : has
    TYPE ||--o{ POKEMON_TYPE : classifies
    TYPE ||--o{ TYPE_EFFECTIVENESS : attacks
    TYPE ||--o{ TYPE_EFFECTIVENESS : defends
    POKEMON ||--o{ POKEMON_ABILITY : has
    ABILITY ||--o{ POKEMON_ABILITY : grants
    POKEMON ||--o{ POKEMON_MOVE : learns
    MOVE ||--o{ POKEMON_MOVE : is_learned
    MOVE }o--|| TYPE : has
    POKEMON ||--o{ ENCOUNTER : is_found
    POKEMON ||--o{ POKEMON_EVOLUTION : participates
    POKEMON ||--o{ POKEMON_EGG_GROUP : belongs_to
    EGG_GROUP ||--o{ POKEMON_EGG_GROUP : contains

    AUTH_USER ||--o{ TEAM : owns
    TEAM ||--o{ TEAM_MEMBER : contains
    POKEMON ||--o{ TEAM_MEMBER : is_used_as
    NATURE ||--o{ TEAM_MEMBER : modifies
    ABILITY ||--o{ TEAM_MEMBER : provides
    ITEM ||--o{ TEAM_MEMBER : holds
    TEAM_MEMBER ||--o{ TEAM_MEMBER_MOVE : knows
    MOVE ||--o{ TEAM_MEMBER_MOVE : is_selected
    AUTH_USER ||--o{ FAVORITE_POKEMON : saves
    POKEMON ||--o{ FAVORITE_POKEMON : is_saved
    AUTH_USER ||--o{ SETTING : configures

    POKEMON {
        int id PK
        int dex_number
        int species_id
        string name
        string form_name
        boolean is_default
        int generation
        int base_stats
    }
    TEAM {
        bigint id PK
        uuid user_id FK
        string name
        int generation
    }
    TEAM_MEMBER {
        bigint id PK
        bigint team_id FK
        int slot
        int pokemon_id FK
        int level
        int ev_columns
        int iv_columns
    }
```

Reference-table entities include `version_group`, `type`, `type_effectiveness`,
`pokemon`, `pokemon_type`, `ability`, `pokemon_ability`, `move`, `pokemon_move`,
`encounter`, `nature`, `item`, `egg_group`, `pokemon_egg_group`, and
`pokemon_evolution`.

User-owned entities include `team`, `team_member`, `team_member_move`,
`favorite_pokemon`, and `setting`.

## Security model

- Reference tables expose `SELECT` to anonymous and authenticated API users.
- The frontend has no reference-table write policies.
- The seed script uses a direct database/owner connection and bypasses RLS.
- Every user-owned table has RLS policies scoped to `auth.uid()`.
- Team members and moves inherit ownership through their parent team.
- Database constraints reject:
  - Levels outside 1–100
  - EVs outside 0–252
  - EV totals above 510
  - IVs outside 0–31
  - Duplicate Pokémon slots within a team
- The `swap_team_member_slots` function performs occupied-slot swaps atomically.
- Fresh installs receive the function and deferrable slot constraint from
  `db/schema_postgres.sql`. Existing databases must apply
  [`db/migrations/20261123_team_slot_swap.sql`](./db/migrations/20261123_team_slot_swap.sql).
- The account-deletion Edge Function validates a bearer token before using the
  server-side service role key to delete the authenticated user.

## Implemented calculations

### Final stats

```text
HP       = floor((2 × Base + IV + floor(EV / 4)) × Level / 100)
           + Level + 10

Other    = floor((floor((2 × Base + IV + floor(EV / 4)) × Level / 100) + 5)
           × NatureMultiplier)
```

Nature multipliers are 1.1 for a boosted stat, 0.9 for a lowered stat, and 1.0
otherwise.

### Damage estimate

```text
Base       = floor(floor(floor(2 × Level / 5 + 2) × Power × Attack / Defense) / 50) + 2
Minimum    = floor(Base × 0.85 × STAB × TypeEffectiveness × Critical)
Maximum    = floor(Base × 1.00 × STAB × TypeEffectiveness × Critical)
```

STAB is 1.5 and a critical hit is 1.5. This intentionally simplifies the full
competitive battle formula to the controls exposed by the app.

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19, React Router 7 |
| Build and development | Vite 8, TypeScript 5 |
| Styling | Custom CSS |
| Database and auth | Supabase: Postgres, Auth, generated REST API |
| Frontend tests | Vitest 5, Testing Library, jsdom |
| Python data pipeline | Python 3, psycopg 3 |
| Hosting | GitHub Pages with GitHub Actions |

## Local setup

### 1. Create Supabase resources

1. Create a Supabase project.
2. Open the SQL editor and run [`db/schema_postgres.sql`](./db/schema_postgres.sql).
3. Enable Email/password in Supabase Authentication providers.
4. Set local auth redirect URLs:
   - `http://localhost:5173/**`
   - `http://localhost:5173/reset-password`
5. For deployed auth, add the GitHub Pages URL and route patterns described in
   the deployment section.

### 2. Configure the frontend

Create `.env.local` in the repository root:

```dotenv
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon-or-publishable-key>
```

Use the project URL and anon/publishable key. Never use or expose a
`service_role` key in a Vite environment variable or in source code.

```powershell
npm install
npm run dev
```

The default Vite development server is `http://localhost:5173`.

### 3. Seed the reference database

```powershell
py -m venv .venv
.venv\Scripts\Activate.ps1
py -m pip install "psycopg[binary]>=3.1"
$env:DATABASE_URL = "postgresql://postgres:<password>@<host>:5432/postgres"
py scripts\seed_pokedex.py --dry-run
py scripts\seed_pokedex.py
```

Prefer the Supabase direct or session-pooler connection string supported by your
network. The database password and `DATABASE_URL` are for local seeding only.

For an already seeded database, form-description overrides can be refreshed
without recreating teams:

```powershell
.\.venv\Scripts\python.exe scripts\seed_pokedex.py --update-form-descriptions
```

Optional form-description tooling:

```powershell
py scripts\list_alternate_forms.py
py scripts\fetch_form_descriptions.py --species raichu vulpix lycanroc
```

The fetch script writes candidate form descriptions from Bulbapedia into CSV
reports. Review output and licensing before copying text into
`data/pokemon_form_descriptions.csv`, or changing a deployed database.

### 4. Deploy account deletion

Deploy the function after providing the required Supabase environment secrets:

```powershell
supabase functions deploy delete-account
```

The function uses `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and
`SUPABASE_SERVICE_ROLE_KEY` from the Supabase Edge Function environment.

### 5. Validate changes

```powershell
npm test
npm run build
```

The test suite currently contains unit/component coverage for routing-adjacent
components, evolution forms, favorites, password/reset flows, settings, themes,
team-building helpers, and the Python seed pipeline.

## GitHub Pages deployment

[`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml) runs tests and
builds on pushes to `main` or manual dispatch. Configure these repository
Actions variables:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

In GitHub Pages settings, select **GitHub Actions** as the build source. In
Supabase Auth URL configuration, set the site URL to:

```text
https://zonkeyzebra.github.io/pokedex-team-builder/
```

and allow:

```text
https://zonkeyzebra.github.io/pokedex-team-builder/**
http://localhost:5173/**
```

The workflow builds with `/pokedex-team-builder/` as the Vite base and copies
`dist/index.html` to `dist/404.html`, allowing direct loads of nested React routes.

## Repository layout

```text
.
├── .github/workflows/deploy.yml
├── db/
│   ├── schema_postgres.sql
│   └── migrations/
├── data/
│   └── pokemon_form_descriptions.csv
├── scripts/
│   ├── seed_pokedex.py
│   ├── fetch_form_descriptions.py
│   ├── list_alternate_forms.py
│   └── build_gym_leaders.py
├── src/
│   ├── components/
│   ├── hooks/
│   ├── lib/
│   └── pages/
├── supabase/functions/delete-account/
├── tests/
├── bulbapedia_cache/
├── pokeapi_csv/
├── imgs/
└── logs-and-reports/
```

Generated or cached data directories are supporting pipeline artifacts. They are
not a substitute for the source database.

## Seed-data notes

- PokeAPI identifiers such as `mr-mime` are stored in the database and formatted
  for display by the frontend.
- Default Pokémon forms use species names; Mega, Gigantamax, regional, and other
  alternate forms are separate Pokémon rows.
- PokeAPI species-level flavor text is the default description.
- Form-specific descriptions can be curated in
  [`data/pokemon_form_descriptions.csv`](./data/pokemon_form_descriptions.csv).
- Let's Go, Legends: Arceus, and Legends: Z-A version groups are excluded from
  learnset rows so spin-off move pools do not appear as main-series learnsets.
- Only held items are seeded because team members need held-item references.
- Encounter rows remain game-specific rather than collapsing to generation-only
  rows.

## Course project status

The core project is implemented: authentication, the reference database, Pokédex,
saved teams, team analysis, battle tools, gym leaders, settings, account
recovery, deployment, and account deletion are complete in the current
repository.

The estimated 30–40 hour project log currently records 23 hours through
December 9, 2026 in
[`logs-and-reports/project-log.md`](./logs-and-reports/project-log.md).

Project collaboration and setup notes are also kept in:

- [`logs-and-reports/collaboration.md`](./logs-and-reports/collaboration.md)
- [`logs-and-reports/setup.md`](./logs-and-reports/setup.md)

## Sources and credits

- [PokeAPI](https://pokeapi.co/) provides the public Pokémon data API and is the
  source model for the seed pipeline.
- [PokeAPI's pokeapi-data repository](https://github.com/PokeAPI/pokeapi) is the
  source of the CSV dump used by `scripts/seed_pokedex.py`.
- [PokeAPI's sprites repository](https://github.com/PokeAPI/sprites) provides the
  normal and shiny sprite URLs used in the app.
- [`domtronn/nuzlocke.data`](https://github.com/domtronn/nuzlocke.data) provides
  the gym and trial battle data used to build the Gym Leaders page.
- [Bulbapedia](https://bulbapedia.bulbagarden.net/) is credited by the
  form-description tooling and report CSV for candidate community-written
  alternate-form Pokédex text. Reuse should follow Bulbapedia's current
  licensing and attribution terms.
- [Supabase](https://supabase.com/) provides Postgres, authentication, REST API,
  RLS, and Edge Function hosting used by the project.
- [React](https://react.dev/) and [React Router](https://reactrouter.com/)
  provide the frontend component and routing stack.
- [Vite](https://vite.dev/) provides development and production builds.
- [GitHub Pages](https://pages.github.com/) and
  [GitHub Actions](https://github.com/features/actions) provide project hosting
  and deployment.
- Team import/export follows the commonly used Pokémon Showdown-style plain-text
  set format.

This is a non-commercial educational fan project and is not affiliated with
Nintendo, Game Freak, or The Pokémon Company. Pokémon and all associated names
and artwork remain the property of their respective owners.
