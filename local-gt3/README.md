# BTG GT module

The GT module runs on the local JSON store in `local-gt3/`. It does not read or
write the live Supabase database.

## Run it

```powershell
cd "E:\Downloads\BTG Site\Site DB"
node server.js
```

Then open `http://localhost:8080/BTG_DriverAttributes.html`. After login there is
a **GT Races** tab and **Facilities → GT Racing** for drivers, team principals
and admins.

## What is in the model

- **69 GT-eligible people**: the 67 drivers in the public cache, one missing
  free agent (Lukus Wright), and the Test Principal. Every one of them can race
  and every one of them can create a team (be a TP in GT).
- **No GT calendar yet.** The Races view is intentionally empty until the 2024
  calendar is published. The 2024 F2 calendar is kept for the F2 travel rule.
- **GT has its own in-universe date**, separate from F1, F2 and XGT:
  `meta.currentDate` is **1 June 2024**. Purchases, contracts, entries, payroll
  and running-cost renewals are dated from the GT clock, and the date is shown in
  the header.
- Every car carries a **new-car specification sheet**: top speed, 0–100 km/h,
  mass, power, torque, gears, aspiration, engine layout, wheelbase, rear weight
  percentage and displacement. A **Specs** button on each car card opens it above
  the current view.
- **15 GT cars**, all using the supplied AMS2 CarViewer renders: Aston Martin,
  Audi, BMW, Chevrolet, Ferrari 296, Ferrari 488, Ford, Lamborghini, Lexus,
  McLaren, Mercedes-AMG, Porsche, Acura, Nissan and Bentley. See
  `gt3/images/cars/README.md`.
- **Unique car listings.** Each listing is one physical car and can only be
  bought once. `Buy new` shows available new cars; `Buy used` shows available
  used cars.
- Used stock is scarce and weighted by price. The cheapest models usually have
  two or three used cars in their pool; the dearest often have none. Only some of
  that pool is on the market on any given day, so a model with no visible used
  car is normal. Used prices and mileage also come from a **UTC daily seed**
  stored in the local DB, so every user sees the same options for that day.
- Selling a car returns it to the market as a **resale** listing. It re-enters as
  new if it still has delivery mileage, otherwise as used.
- The garage car picker is **two-pane**: pick a model on the left and its new/used
  listings appear on the right as full car cards, each with that car's own livery
  image, mileage and price. New and used are separate tabs. Clicking any car image
  opens a full-size view.
- The car grid adapts to the screen: 4 columns on a typical desktop and up to 5
  on very wide screens.
- **305 garage locations across 193 countries**, selected from a world map.
  Every country has at least one location; larger markets have several.
  Sizes: Single Bay, Double Bay, Triple Bay, Quad Bay and Team HQ (8 cars).
- No teams are seeded. Users create and name their own teams.
- Once you own a team, GT Racing switches between your **team entry** and your
  **privateer entry** from a bar above the tabs. Teams are listed first, the
  privateer second. Everything — wallet, garages, cars, entries, contracts —
  follows the selected entry.
- There is no identity switcher in the UI. The module always acts as the logged-in
  user; admins get their own driver identity rather than an "acting as" control.
- Labels use **GT** rather than a single class, so the same buying and garage
  flows can serve other GT classes when they are added.
- A **Team HQ** adds four junior slots. Juniors are team members but not race
  seats; they can be promoted to a race seat.
- The team owner can always drive their own car without a contract.

## Facilities

The dashboard has a **Facilities** tab with subtabs, in this order:

- **F1** — stub.
- **XGT** — stub.
- **GT Racing** — garage map, My Garage, team signup and GT contracts.

Drivers only see **GT Racing**. A TP sees their own series subtab(s) plus
**GT Racing** (F1 and XGT if they run a team in both). Admins see all three.

Race entries live separately under **GT Races**. Each entry uses the selected
entry. Rounds whose report-by deadline has passed are shown as **Closed** and
cannot be entered.

In GT Racing:

- Signing up as a team costs **€300,000** plus whatever team budget is deposited.
- Teams can be listed for **public sale**. The owner sets a starting bid; the
  highest bidder after **3 days of server time** wins the team and all its assets
  (budget, cars, garages, contracts and entries). Bids are held immediately and
  refunded when outbid, team assets are locked while listed, and the sale cannot
  be cancelled once a bid exists.
- Every GT team carries a **series marker** (GT3 today). The create form has a
  GT series selector and the team card shows the series tag; GT4 and other GT
  series will appear in that list when those grids open.
- GT3 is a first-class series in the site series table (tier 2), alongside
  F1, F2 and XGT.
- Team owners can upload a **team logo** (PNG/JPEG/WebP/GIF/SVG, max 300 KB).
  Logos always display in a square 1:1 frame and are contained, never stretched
  or cropped.
- Team owners can **rename the team** for **€180,000** (effective immediately),
  or reserve a **next-season name for €50,000**. The reserved name is applied
  automatically when the season rolls over. Fees come from the team budget.
- Team money only moves one way: you can add funds from your own wallet, but you
  cannot withdraw team money back to yourself. Instead the team owner can draw a
  **salary** paid monthly, capped at **15% of the team's racing income** (pay-for-seat
  and prize money). The cap and the monthly payment are shown before saving.
- The **Team HQ** is a headquarters building, not an eight-car workshop, and is priced accordingly (roughly €2M–€16M depending on location).
- Garages can be **bought or rented**. Rent is paid upfront for 1, 3, 6 or 12 months and is roughly 0.5% of the purchase price per month.
- Rented garages work like owned garages for car storage, but cannot be sold or transferred to a team. Rent includes running costs.
- **Owned garages have annual running costs**: 2.5% of the unit price per year,
  split into buildings and contents insurance, maintenance and repairs, utilities
  and security, and compliance and inspections. The first year is charged at
  purchase; later years are charged when due. The garage card shows the annual
  figure and a **Costs** button opens the breakdown.
- Cars are bought into an **empty garage slot** from My Garage.
- A privateer can own at most **2 GT3 cars**. Move one to a team or sell one
  before buying another; the server rejects a third.
- GT car sales are temporarily limited to **privateers**. Teams and F1, F2 and
  XGT drivers are blocked at checkout until sales are released; the server
  rejects the purchase and the UI hides the buy actions. **Garages are not
  restricted** — any team or privateer entry can buy or rent one.
- Personal garages can be moved to a team for a **20% transfer fee** (the garage must be empty).
- Team garages cannot be handed out, but can be sold for **20% of their purchase price** (empty only).
- Cars can be sold for **40% of their purchase price**. The sale records whether the car was new or used and its mileage.
- New cars arrive with **50 km**. Used cars get a random **2,000–12,000 km**, which slightly shifts the used price.
- Every owned car costs money whether or not it races. Annual running costs run
  from about **€4,300** for the cheapest GT to **€7,850** for the dearest, split
  into storage insurance (fire, theft, damage), preventive maintenance, fluids
  and lubricants, battery maintenance and a safety-equipment renewal reserve.
  The first year is charged when the car is bought; later years are charged when
  they fall due. The My Garage row shows the annual figure and a **Costs** button
  opens the full breakdown.
- Only the **owner of the GT team** can move a personal car into it, for a **20% car transfer fee**.
- If the team already has a free garage slot, only the car moves. If not, the
  car's current personal garage moves with it too — **both 20% fees apply**.
- Admins get a **Car Ownership** view: every owned car with its livery image,
  owner (privateer or team), garage, condition, mileage, price, annual running
  cost and purchase date. Dates use the GT in-world clock. It is searchable,
  filterable, paged, and clicking a thumbnail opens the full image.
- Admins get an extra **Discounts** subtab. Each driver can be given **50% off
  their first car and first garage**. Re-enabling a discount resets both uses.
  The list is a compact searchable table with active/inactive filters and
  pagination, so it stays usable with a full grid.


## GT contracts

A team signs a driver to a **season** contract or a **single-race** contract.
Either can include a **pay-for-seat** payment from the driver to the team. The
entry flow only offers drivers whose contract covers the selected round (plus
the owner).

## Permissions and F2

- Drivers contracted to an **F1 or XGT** team need their main team principal's
  permission before every GT entry. F2 has no TPs, so F2 drivers are exempt.
- Permission requests appear in the Mail tab with a **Pending** tag, and can be
  approved or denied there. Only the driver's main team can approve.
- An **F2 driver** also has to fit the GT round between F2 rounds, including
  travel time. The entry modal shows the F2 check and the server rejects a round
  that cannot be reached in time.

## Mail tags

The dashboard Mail tab now shows tags and a tag filter:

- **Team Mail** — mail from drivers who currently have a contract at the same
  team for the selected season.
- **Contract talks** — contract offers and contract-related mail.
- **Pending** — offers or permission requests that still have an accept/deny
  action.

## Money model

- Entry fee: €9,500 for a 2-day round, €6,500 for a 1-day round.
- Transport is charged on every entry:
  - If the car raced within the last **14 days**, the leg starts at the previous
    circuit (race-to-race).
  - Otherwise the leg starts at the car's home garage.
  - You must **report by the arrival deadline**: the Thursday before a 2-day
    weekend, or the Friday before a 1-day weekend.
  - The cheapest feasible mode is chosen from **road, sea freight and air
    freight** using the available days. Road is used when it can arrive in time;
    sea is used when there is enough time; otherwise air freight is used.
  - If even air freight cannot arrive before the deadline, the entry is blocked.
  - **Island nations** use sea/air freight and add a **€3,500 island handling
    surcharge**. Road-linked islands can still use the road: GB ↔ mainland
    Europe via Eurotunnel, Singapore ↔ Malaysia, Hong Kong/Macau ↔ China and
    Bahrain ↔ Saudi Arabia.
  - Same-country island moves can still use the road network.
- Optional race-support package uses the supplied running-cost table:
  - 2-day: €28,400 total
  - 1-day: €18,465 total
- **GT uses the money already in the database.** Driver balances come from
  `Driver Finances` and team-principal balances from `TP Finances`; the engine
  syncs them on every call and writes changes back in the same transaction as
  the state (`gt3_commit`). There is no separate GT wallet.
- Team budgets are the only GT-specific pot. Creating a team deposits money
  from the owner's database balance into the team. Team entries and running
  costs are paid from the team budget; privateer entries from the driver
  balance.
- A full-season entry is priced at €83,500 (Pro) or €75,000 (Bronze) per car.
  It covers entry fees only; transport and support remain per round.
- Later rounds can be ordered early. Transport is recalculated in date order for
  the car, and the difference is credited or charged automatically.

## API

**Live (Supabase Edge Function `gt`):**

`POST https://jocmjietuviegelluiev.supabase.co/functions/v1/gt`

```json
{ "action": "gt3", "op": "state", "token": "<dashboard session token>" }
```

`op` is either `state` or one of the engine actions (`buyCar`, `buyGarage`,
`createTeam`, `enterRace`, ...). The function validates the dashboard session
token, maps it to the GT identity and returns `{ ok, result, state, identityId }`.
The engine state is one JSON document in `gt3_state`, written with an optimistic
version check so concurrent purchases cannot double-sell.

The static site uses this function whenever it is not served from port 8080.
Deploy it with:

```powershell
npx supabase functions deploy gt --no-verify-jwt --remote=jocmjietuviegelluiev --yes
```

**Local (Node):** `server/gt3-local.js` handles:

- `GET  /api/gt3/state`
- `POST /api/gt3/action`

`server/gt3-local.js` handles:

- `GET  /api/gt3/state`
- `POST /api/gt3/action` - `ensureIdentity`, `createTeam`, `depositTeam`,
  `setTeamSalary`, `addTeamDriver`, `removeTeamDriver`, `addTeamJunior`,
  `removeTeamJunior`, `promoteJunior`, `buyGarage`, `buyCar`,
  `assignCarGarage`, `sellCar`, `moveCarToTeam`, `transferGarageToTeam`, `sellGarage`,
  `setDriverDiscount`, `buySeasonEntry`, `signGt3Contract`, `cancelGt3Contract`,
  `requestPermission`, `decidePermission`, `decideAllPermissions`,
  `enterRace`, `withdrawEntry`

There is no reset endpoint and no test top-up. To start over, stop the server and
copy `local-gt3/gt3-seed.json` over `local-gt3/gt3-db.json`.

Data is written atomically to `local-gt3/gt3-db.json`. That file is gitignored;
`gt3-seed.json` is tracked.

Car purchases use a `listingId`; each listing is one unique car. Actions are
serialized so the same listing cannot be sold to two buyers at once.

The world map uses the bundled [jsVectorMap](https://github.com/themustafaomar/jsvectormap)
library under `vendor/jsvectormap/` (MIT).

## Supabase tables

The action engine runs from `gt3_state`, while the normalised tables are
provisioned for reporting and future SQL work:

| Local collection | Suggested table |
| --- | --- |
| `cars` | `gt3_car_catalog` |
| `races` | `gt3_races` / `races` for the GT3 series |
| `f2Races` | reuse the live `races` / `race_seasons` F2 data |
| `garageLocations` | `gt3_garage_locations` |
| `teams` | `gt3_teams` |
| `gt3Contracts` | `gt3_contracts` |
| `ownedCars` | `gt3_owned_cars` |
| `ownedGarages` | `gt3_owned_garages` |
| `entries` | `gt3_race_entries` |
| `seasonEntries` | `gt3_season_entries` |
| `permissionRequests` | `gt3_permission_requests` |
| `transactions` | `gt3_transactions` |

The server-side validation in `server/gt3-local.js` should move to Postgres RPCs
so balances, garage capacity, contracts and entry uniqueness are enforced
transactionally.

The storage schema is in `supabase/migrations/20261209000000_gt_marketplace.sql`
(tables) and `20261210000000_gt3_state.sql` (engine state + versioned writer).
Both are applied on the live project. The tables are closed to
`anon`/`authenticated`; only the edge function's service role touches them.
