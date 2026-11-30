# Deployment and maintenance

The Vite production build uses the GitHub Pages project path `/Food-Trade-Navigator/`. All assets and data remain on the same static origin. No accounts, paywalled data services, visitors' credentials, telemetry, database or WebGL are required.

## Owner enablement

1. Review the draft PR, data rights and boundary treatment. The FAOSTAT series have public CC BY 4.0 terms subject to third-party exceptions. Decide whether the FAO-disseminated products may be redistributed in your intended deployment.
2. Merge the reviewed PR to `main` through GitHub. Keep the repository public for the free Pages setup. In **Settings → Pages → Build and deployment → Source**, choose **GitHub Actions**. If the `github-pages` environment uses deployment branches, allow `main` only.
3. Go to **Actions → Publish reviewed snapshot to Pages → Run workflow** on `main`. Select the publication confirmation after review and dispatch. This downloads and checks source archive SHA-256 against the release lock, builds, tests and uploads the complete site before invoking Pages deployment.
4. Check both Actions jobs, open the URL in the workflow output, verify the default Egypt view and download a CSV. The expected project address is `https://bakodramane.github.io/Food-Trade-Navigator/`.

No GitHub Actions secret is required for bulk downloads. A future API adapter should validate provider authentication from its official documentation before using the existing secrets. Never expose credentials to PR workflows or the frontend.

## Check and review a data revision

The refresh workflow runs monthly or on dispatch from `main`. It checks metadata first. When a source release changes, it creates a review artifact with the candidate manifest, a reconciliation report and a baseline diff. It has read-only permissions and cannot deploy. Vendor revisions with unchanged release dates are caught by the SHA check when a deployment is attempted.

Download the candidate workbook-free JSON evidence. Build the archives locally, reproduce a fresh stratified set of observations and review changes to source rights, geography, product classification, year coverage and reconciliation. Update `config/approved-sources.json`, the reconciliation baseline and fixed-release E2E expectations in a reviewed PR. Dispatch publication only after merging that update. Source URLs can be overwritten in place. Keep a separately retained, authorised copy of each approved raw pair or built static artifact. The refresh job holds review evidence for 30 days, and Pages build artifacts expire after 14 days.

For rollback use the previous successful artifact or rebuild from the previous verified raw archives and the corresponding application commit. Revert the release lock and application changes as appropriate before dispatch. A rebuild from upstream fails safely if the locked archives are no longer available. For an interrupted local build, confirm the build process has stopped before clearing its lock. A leftover staging directory may hold the previous snapshot.

Report vulnerabilities privately through the repository's **Security → Report a vulnerability** if available, or contact the maintainer privately. For dependencies use pinned changes and rerun `npm audit`, tests and the Pages-path build. The HTML applies a same-origin Content Security Policy, the app sets source labels as text, and the ZIP reader does not extract members to disk.
