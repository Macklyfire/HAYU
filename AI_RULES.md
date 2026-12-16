# Tech Stack

- You are building a React application.
- Use TypeScript.
- Use React Router. KEEP the routes in src/App.tsx
- Always put source code in the src folder.
- Four strictly isolated modules under src/ (routes live in src/App.tsx):
  - src/portfolio/ — personal website + Super Admin CMS, served at `/`
  - src/pms/ — Golanjor Rural Municipality PMS (pages/, components/, context/), served at `/pms` and `/pms/*`
  - src/thekka-sathi/ — Thekka Sathi Pro bidding portal, served at `/thekka-sathi` and `/thekka-sathi/*`
  - src/evaluation/ — Bid & Technical Evaluation System (EvaluationApp.tsx → EvaluationWorkspace.tsx, scoped evaluation.css), served at `/evaluation` and `/evaluation/*`; localStorage-only, no backend
- Shared utilities stay at the top level: src/lib/ (incl. src/lib/data/ registries), src/utils/, src/types/ — import via `@/lib/*`, `@/utils/*`, `@/types/*`. Never import from another module's folder.
- The main page (default page) is src/portfolio/PersonalWebsite.tsx at `/`; the PMS workspace page is src/pms/pages/Index.tsx (via src/pms/PmsApp.tsx).
- UPDATE the main page to include the new components. OTHERWISE, the user can NOT see any components!
- ALWAYS try to use the shadcn/ui library.
- Tailwind CSS: always use Tailwind CSS for styling components. Utilize Tailwind classes extensively for layout, spacing, colors, and other design aspects.

Available packages and libraries:

- The lucide-react package is installed for icons.
- You ALREADY have ALL the shadcn/ui components and their dependencies installed. So you don't need to install them again.
- You have ALL the necessary Radix UI components installed.
- Use prebuilt components from the shadcn/ui library after importing them. Note that these files shouldn't be edited, so make new components if you need to change them.
