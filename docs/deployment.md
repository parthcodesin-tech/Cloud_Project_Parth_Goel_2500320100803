# Zero-cost deployment guide

Use the course-approved free tiers only. Do not enter a payment card, enable paid extras or agree to a paid or pay-as-you-go plan. If offered only a paid path, stop that setup. No live resources are included.

**Timing.** The supplied announcement closed on 20 December 2026. The brief disallows pushes and redeployments after the deadline until evaluation ends. Use these instructions for an independent project or a new faculty-approved window. Keep real commit dates. For an eligible run, verify the health endpoint before submission and keep the app available for seven days after the deadline.

## 1. Publish from the repository folder

Verify that you are inside the extracted **RackPilot** folder. It contains `package.json` and `.gitignore`. Create a new empty repository named RackPilot in your own GitHub account. For the proposed GitHub username, the commands in PowerShell are below. Change the owner or name if needed. Review the staged list before the commit. Do not stage local data or secrets. Keep existing unrelated repositories separate.

~~~powershell
git init -b main
git add .
git status
git commit -m "Add RackPilot IaaS simulator and tests"
git remote add origin https://github.com/parthcodesin-tech/RackPilot.git
git push -u origin main
~~~

## 2. Prepare the two services

Use a personal, non-commercial Vercel Hobby project. Import the repository with the repository root selected. `vercel.json` sets the install command, `npm run build` and output `frontend/dist`. Copy the production origin including https and no path. Server sign-in is connected in step 5.

In MongoDB Atlas, create a Free cluster. Select the Free option. Create a database user with readWrite only on database `rackpilot`. Use a unique password. Copy the drivers connection string and insert the database user and URL-encoded password. Keep it private. Never put this string into React, Vercel or GitHub.

## 3. Deploy the API

On Render create a Web Service from the same repository. Choose Node, branch main, repository root, **Free**. The manual settings below correspond to `render.yaml`. Choose either manual creation or a blueprint, not both.

| Setting | Value |
|---|---|
| Build | `npm ci --include=dev && npm run build` |
| Start | `npm start` |
| Health check | `/health` |
| NODE_VERSION | `24` |
| NODE_ENV | `production` |
| MONGODB_URI | Private Atlas connection string |
| JWT_SECRET | Random value generated privately, e.g. 48 random bytes encoded as hex |
| OPERATOR_PASSWORD | Private unique password, 12–72 bytes |
| EVALUATOR_PASSWORD | Different temporary password, 12–72 bytes |
| FRONTEND_URL | Exact Vercel production origin, including https |
| CSE_PASSWORD, AI_PASSWORD, ROBOTICS_PASSWORD | Different private passwords to enable those logins |

Create a secret locally using `node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"`. Put the result only in the Render secret field. Do not override PORT. The application uses the assigned port.

## 4. Permit Render to reach MongoDB

In the Render service, open Connect → Outbound. Copy every displayed outbound range. Add those CIDR entries to the Atlas project's IP access list. These ranges are shared, so keep private credentials and restrict database privileges. Avoid allowing the entire internet. The first service startup can fail while network access is pending. After access is active, redeploy the service if needed.

Open the Render origin followed by `/health`. Check roll_no 2500320100803, problem 1, the first seven characters of your actual deployed Git commit, status ok and storage mongodb. An uncommitted local copy cannot prove a live deployment. An unavailable database can prevent startup or produce a 503 response. Check the URI, database user's permissions, IP access list and service logs.

## 5. Link and verify the frontend

On Vercel set `VITE_API_URL` to the exact Render HTTPS origin without `/api` or a trailing slash. Redeploy the frontend because Vite reads this variable at build time. Only this public URL belongs in the frontend. On Render verify that `FRONTEND_URL` exactly matches the Vercel production origin.

Visit the Vercel production site, choose Sign in and use evaluator with your private evaluator password. Create a machine and sign in again after refreshing. If it does not persist, ensure the initial Local demo is not being mistaken for the server. A sleeping Render Free service can take about a minute to wake up. Open the health link before a demonstration.

The API can serve the compiled frontend for local checks. Use Vercel or another approved frontend host for the assessment deployment. Verify the operator and at least two tenant logins separately from the evaluator workspace.

## What to record

Record the real frontend URL, API health URL, public repository URL, demo link and diagram only after testing. Give the evaluator username and private temporary password directly to the evaluator through the approved channel. Keep them out of screenshots and the repository. Rotate the password and JWT secret when access should end. Use an honest AI disclosure.

## Provider references

- [Render free service constraints](https://render.com/docs/free)
- [Render outbound addresses](https://render.com/docs/outbound-ip-addresses)
- [Render Web Services](https://render.com/docs/web-services)
- [Atlas Free cluster](https://www.mongodb.com/docs/atlas/tutorial/deploy-free-tier-cluster/)
- [Atlas IP access list](https://www.mongodb.com/docs/atlas/security/ip-access-list/)
- [Vercel Hobby](https://vercel.com/docs/plans/hobby)
- [Vercel Vite environment variables](https://vercel.com/docs/frameworks/frontend/vite)
- [Build commands and output folders](https://vercel.com/docs/builds/configure-a-build)

- [Render deployment commit environment variable](https://render.com/docs/environment-variables)
