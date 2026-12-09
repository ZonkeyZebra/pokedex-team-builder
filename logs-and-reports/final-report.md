# Final Project Report

## Project summary

This Pokédex and Team Builder is a responsive React and Supabase web application for browsing Pokémon from Generations 1–9 and building competitively configured teams of up to six Pokémon. It combines a searchable reference database with favorites, team import/export, stat and damage calculations, move coverage, defensive matchup analysis, team comparison, account management, and a mobile-friendly interface.

Live project: <https://zonkeyzebra.github.io/pokedex-team-builder/>

## Diagrams

### System architecture

```mermaid
flowchart LR
    User["User"]

    subgraph Client["Browser SPA"]
        Router["React Router pages"]
        UI["Team builder and battle tools"]
        Local["Local stat, damage, and team analysis"]
        AuthClient["Supabase auth client"]
        Router --> UI
        UI --> Local
    end

    subgraph Services["Hosted services"]
        Pages["GitHub Pages"]
        SupabaseAuth["Supabase Auth"]
        REST["Supabase REST API"]
        Postgres[("Postgres with RLS")]
        Edge["Account deletion Edge Function"]
    end

    User --> Pages
    Pages --> Router
    User --> AuthClient
    AuthClient --> SupabaseAuth
    AuthClient --> REST
    REST --> Postgres
    AuthClient --> Edge
    Edge --> SupabaseAuth
```

### Team-building flow

```mermaid
sequenceDiagram
    actor User
    participant App as React app
    participant Auth as Supabase Auth
    participant DB as Postgres

    User->>App: Sign in
    App->>Auth: Email/password authentication
    Auth-->>App: Session and JWT
    App->>DB: Load reference and owned-team data
    DB-->>App: Pokémon, moves, types, natures, teams
    User->>App: Create or edit a team
    App->>App: Calculate stats and matchup analysis locally
    App->>DB: Save member, move, favorite, or account-setting changes
    DB-->>App: Success or RLS/constraint error
```

### Data model

```mermaid
erDiagram
    AUTH_USER ||--o{ TEAM : owns
    AUTH_USER ||--o{ FAVORITE_POKEMON : saves
    AUTH_USER ||--o{ SETTING : configures
    TEAM ||--o{ TEAM_MEMBER : contains
    POKEMON ||--o{ TEAM_MEMBER : represents
    NATURE ||--o{ TEAM_MEMBER : modifies
    ABILITY ||--o{ TEAM_MEMBER : provides
    ITEM ||--o{ TEAM_MEMBER : holds
    TEAM_MEMBER ||--o{ TEAM_MEMBER_MOVE : knows
    MOVE ||--o{ TEAM_MEMBER_MOVE : is_selected
    POKEMON ||--o{ POKEMON_TYPE : has
    TYPE ||--o{ POKEMON_TYPE : classifies
    POKEMON ||--o{ POKEMON_MOVE : learns
    MOVE ||--o{ POKEMON_MOVE : is_learned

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
    }
    POKEMON {
        int id PK
        int dex_number
        string name
        string form_name
    }
```

## Demo video or GIF

Here is a video/gif that demonstrates this website:
[video wil go here]

## What did you learn?

1. **Full-stack ownership boundaries matter.** Supabase Row Level Security is most reliable when every user-owned table is scoped to `auth.uid()`, while public Pokémon reference data is read-only.
2. **Database constraints protect data outside the UI.** Server-side checks for levels, EV/IV limits, slot uniqueness, and EV totals prevent invalid sets even when requests arrive outside the React app.
3. **Derived calculations belong close to the browser.** Computing final stats, type matchups, coverage, and damage locally keeps team editing fast and reduces API round trips.
4. **Responsive UI work needs real edge-case testing.** Alternate forms, mobile drawers, team slots, and route transitions required repeated layout and component testing rather than desktop-only implementation.
5. **Data integration is a real engineering task.** Seeded PokeAPI CSV data covered the reference model, but a separate Bulbapedia fetch-and-curation process was needed for form-specific descriptions.

## Does your project integrate with AI? If yes, describe.

No, the deployed application does not currently call an AI model. Team analysis is deterministic: it uses the local type chart, selected moves, base stats, EVs, IVs, nature, and damage formula from the project data. AI was only used as a development tool.

## How did you use AI to build your project?

I used Claude during initial planning to refine the project scope and architecture. During implementation, I used AI-assisted coding help to discuss design alternatives, identify implementation and validation edge cases, troubleshoot TypeScript and database behavior, draft focused test cases, and improve UI and report wording. I reviewed and verified generated suggestions against the repository, then ran the Vitest suite and production build before keeping changes. Overall, it was combination of switching between Claude, Github Copilot, and my own local testing.

## Why this project is interesting to you

I've been a Pokémon fan for a long time and have spent many hour trying to find the perfect Pokédex or team building tool that I could use alongside the games. There were many different applications that could often do one of these things, but often if it did both or even if it did one well, many features would be locked behind a paywall. Oftentimes there were also things I just wished these other tools would have, but didn't. So I decided to make my own! This wasn't my first time attempting to make a tool like this, but this has been one of my most successful and one I think I am the most satisfied with so far.

## System qualities

### Failover strategy

The project uses hosted services rather than a custom server cluster. GitHub Pages serves the static frontend with a versioned `dist` deployment and a `404.html` fallback for direct loads of React routes. Supabase provides managed authentication, Postgres, REST, and Edge Function hosting. The account-deletion function validates the bearer token before using the service-role key.

There is no active-active application failover or local database replica in this course project. The main operational limitation is that the free Supabase project can pause after inactivity.

### Scaling

The frontend is static and can scale through GitHub Pages and browser-side rendering. Route components are lazy-loaded, and expensive team calculations run locally. Supabase scales the managed backend and database for ordinary project traffic; user-owned rows are isolated through RLS and indexed/unique database constraints.

The seeded PostgreSQL reference dataset is approximately 42 MB, below the documented 500 MB free-tier database limit. No custom autoscaling is implemented, so further growth would require a paid or separately managed Supabase tier and potentially caching or pagination changes.

### Performance

Reference and user-owned data are loaded only as needed by pages and team selections. Team calculations use in-browser data structures and run without waiting for an API for every stat or matchup change. Team member text changes are debounced for 400 ms and pending edits are flushed when switching teams or leaving the editor, reducing write volume. Supabase requests for multiple reference datasets are grouped with `Promise.all` where possible, and route-level code splitting keeps initial loading focused.

### Authentication

Email/password sign-up and sign-in use Supabase Auth. Authenticated routes require a session; users who are not signed in are redirected to sign-in. Session state is observed by the auth provider, and protected data is returned only under JWT/RLS policies. Password recovery and reset use authenticated redirect flows. Confirmed account deletion is performed through a bearer-token-authenticated Supabase Edge Function.

The public frontend receives only the Supabase URL and public anon/publishable key. The database service-role key exists only in the Edge Function environment and is never embedded in Vite variables or source code.

### Concurrency

The team editor tracks debounced and in-flight saves so that edits and save status remain coherent. Pending saves are flushed before switching teams or closing the editor, while a save-state counter prevents one completed request from prematurely reporting success while others are still active.

Occupied team-slot swaps run in a PostgreSQL `swap_team_member_slots` function. The function locks both occupied rows, verifies the team-owned slots, defers the unique-slot constraint, and swaps both slots in one database transaction. Database constraints reject invalid EV/IV values and duplicate slots, and RLS ensures that team ownership is enforced even for direct API requests.