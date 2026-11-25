# Vercel setup

The repository owner connects the private GitHub repository to Vercel, selects the Next.js preset and tracks `main` for production. Expose Vercel system variables so the repository build can identify production git deployments.

Set `DATABASE_URL` to a PostgreSQL connection with `CONNECT`, schema `USAGE` and `SELECT` on the application tables. Set `DATABASE_WRITE_URL` to the direct migration connection in Production. Use isolated Preview values if preview deployments need data. `CONTACT_EMAIL` is optional.

Push or merge to `main` for automatic delivery. On Vercel Hobby, make the production commit through the GitHub account linked to the Vercel project. Automatic deployments are enabled for `main`. The owner can create previews explicitly with isolated credentials. Vercel builds Next.js, applies pending Alembic migrations and serves FastAPI through `api/index.py`. A failed migration aborts the new deployment. Keep migrations compatible with the previous application during rollout. Before first use, import the aggregates locally into the production database after the schema is in place. Data updates run separately from application deployments.

Run both services locally with `npm run build` and `npm run start` after preparing the database. For database verification, check `/api/health` and `/api/dataset` together. [Vercel Python runtime](https://vercel.com/docs/functions/runtimes/python)
