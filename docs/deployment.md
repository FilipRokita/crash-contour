# Vercel setup

Vercel serves Next.js and runs the FastAPI application through `api/index.py`. PostgreSQL stores the datasets.

1. **Connect the repository.** Import the GitHub repository into Vercel, select the Next.js preset and set `main` as the production branch. Expose Vercel system variables so the build can identify production Git deployments.
2. **Set environment variables and database permissions.**

   | Variable             | Value                                                                                        |
   | -------------------- | -------------------------------------------------------------------------------------------- |
   | `DATABASE_URL`       | PostgreSQL connection with `CONNECT`, schema `USAGE` and `SELECT` on the application tables. |
   | `DATABASE_WRITE_URL` | Direct writable connection for Alembic. Set this in Production.                              |
   | `CONTACT_EMAIL`      | Optional public contact email.                                                               |

   Use isolated credentials if you create a preview that needs data.

3. **Deploy from `main`.** Push or merge to `main` to trigger an automatic deployment. On Vercel Hobby, use the GitHub account linked to the Vercel project for the production commit. The build applies pending Alembic migrations after building Next.js. A failed migration aborts the deployment. Keep migrations compatible with the previous application during rollout.
4. **Import the first dataset.** Once the schema is in place, follow the [data import guide](data.md#import-a-dataset) from your local checkout against the production database. Data updates run separately from application deployments.
5. **Verify the deployment.** Check `/api/health` and `/api/dataset`, then open the map and confirm the imported dataset is visible.

To test the production build locally, prepare the database and run `npm run build` followed by `npm run start`. See the [Vercel Python runtime documentation](https://vercel.com/docs/functions/runtimes/python) for details about the API function.
