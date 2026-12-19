# benradler.com
This is a Ruby 4.0.7 / Rails 8.1 app. It does the following:
* displays a portfolio homepage with personal information and work history - [link](https://benradler.com)
* offers a contact form - [link](https://benradler.com/#contact)
* offers a newsletter signup form
* includes an interactive Lab with a Composition Studio, Simulated City, and Site Control Room - [link](https://benradler.com/lab)
* renders Markdown-formatted blog posts as HTML - [link](https://benradler.com/blog)
* synchronizes Flickr photo metadata into PostgreSQL and renders the gallery using photoswipe.js - [link](https://benradler.com/photography)

## Development

Follow these instructions to get the app running locally. Install Docker with
Compose (`docker-compose`, as used by `Procfile.dev`) for the container services.

Before starting either development setup, create your local environment file:

```shell
cp .env.example .env
# edit .env with the credentials needed for the integrations you use
```

The Docker web service requires `.env`; native Rails loads it through dotenv.
Keep local credentials out of Git.

### Start Everything with docker-compose

```shell
# start everything
docker-compose up

# start everything, detached from terminal
docker-compose up -d

# only build the docker containers
docker-compose build
```

### Start Postgres with docker-compose

This automatically restores the raw sql dump from `db/init/00-heroku_dump.sql` onto the database on first start.

```shell
# start db container inside docker
$ docker-compose up -d db

# or if the container is already created
$ docker-compose start db

# this will stop & remove the container but leave the db data volume intact.
$ docker-compose down

# this will stop & remove the container AND remove any volumes declared in docker-compose.yml,
# effectively destroying the db
$ docker-compose down -v
```

If you wish to generate an updated heroku sql dump:

```shell
# get the database url
DB_URL=$(heroku config:get DATABASE_URL --app benradler)

# write the dump to the initialization directory for a future empty database
docker run --rm \
  -v "$(pwd)/db/init":/backups \
  postgres:17.4 \
  pg_dump \
    --no-owner \
    --no-acl \
    --format=plain \
    --file=/backups/00-heroku_dump.sql \
    "$DB_URL"
```

### Run commands inside docker containers

```shell
# run the rails console
docker-compose exec web rails c

# run unit tests (set RAILS_ENV=test)
docker-compose exec -e RAILS_ENV=test web bundle exec rspec

# JS feature specs will precompile assets once automatically
```

### Run Rails and asset bundlers on the host

Install Ruby **4.0.7**, Node.js **22.x**, and Yarn **1.x** (the Docker image uses
1.22.19). Versions are declared in `.ruby-version`, `Gemfile`, and `package.json`.
This setup runs Rails and asset watchers on the host, with PostgreSQL in Docker.
`bin/dev` starts all four processes through `Procfile.dev` and requires Foreman.

Setup (one time, after creating `.env` above)

```shell
# install dependencies
brew bundle

# install the process manager used by bin/dev
gem install foreman

# install dependencies
bundle install
yarn install --frozen-lockfile

# start PostgreSQL and apply pending migrations
docker-compose up -d db
bin/rails db:prepare
```

One-shot command to start everything

```shell
./bin/dev
```

`bin/dev` clears generated precompiled assets before starting Rails and the JS/CSS
watchers. After changing frontend source files, wait for the relevant watcher to
finish and refresh the browser; the development processes do not need restarting.

Start everything individually

```shell
# start PostgreSQL
docker-compose up -d db

# start the rails web server
bundle exec rails s

# watch JS bundles with esbuild
yarn build:js:watch

# watch CSS bundles
yarn build:css:watch

# start the guard watcher for tests and code formatting
guard
```

Open the browser

```shell
# docker-compose, or `bundle exec rails s` started on its own
open "http://localhost:3000"

# bin/dev (Foreman assigns port 5000 unless you pass -p)
open "http://localhost:5000"
```

### Test on an iOS device on the same network

By default Rails only listens on `localhost`, so other devices can't reach it.
`bin/dev` also starts Rails on port 5000, which macOS's AirPlay Receiver already
listens on. Requests from a phone to port 5000 reach AirPlay instead, which returns
a blank page. Listen on all network interfaces and use a different port:

```shell
BINDING=0.0.0.0 bin/dev -p 5100

# find the Mac's local network IP address
ipconfig getifaddr en0
```

With the iPhone or iPad on the same Wi-Fi network, open `http://<mac-ip>:5100` in
Safari. Type the `http://` explicitly; otherwise Safari tries HTTPS and shows a
certificate warning. If macOS asks whether Ruby may accept incoming connections,
allow it.

The docker-compose web service already listens on all interfaces at
`http://<mac-ip>:3000`.

To debug on the device, turn on Settings → Apps → Safari → Advanced → Web
Inspector, connect the device to the Mac with a cable, then open the device's page
from the Develop menu in Safari on the Mac.

## Deployment

This app is deployed to heroku via a docker container, using the `container` stack.

The current manual and CircleCI deployment paths build and push the `web` image
with `heroku container:push web`, then release it with `heroku container:release web`.
The image starts through [`entrypoint.sh`](./entrypoint.sh), which runs
`bundle exec puma -C config/puma.rb`. Web startup does not run migrations.

[`heroku.yml`](./heroku.yml) also declares a release command for Heroku's
manifest-based build flow, but that is separate from the Container Registry flow
used here. [Container Registry release phases](https://devcenter.heroku.com/articles/container-registry-and-runtime#release-phase)
require a separately pushed and released `release` process image; the checked-in
CI workflow only pushes and releases `web`. Do not assume it automatically runs
[`release-tasks.sh`](./release-tasks.sh). When a deployment includes schema changes,
run migrations explicitly against the released app:

```shell
heroku run bundle exec rails db:migrate --app benradler
```

The Flickr synchronization is intentionally not part of web dyno startup. It runs via Heroku Scheduler so a slow Flickr response cannot make a freshly deployed web dyno return errors while it is coming up. Web requests read only from PostgreSQL and never call Flickr directly.

### Automatic Deployments

Automatic deployments are configured in [`.circleci/config.yml`](.circleci/config.yml). The `build_test_deploy` workflow runs the `test` job, which builds the test image, precompiles assets, runs RSpec, and runs RuboCop. After it passes on `master`, the `deploy` job generates the test inventory and invokes `heroku container:push web` followed by `heroku container:release web`.

Authentication uses `HEROKU_API_KEY`, with `HEROKU_APP_NAME` selecting the target app. Configure both in CircleCI project environment variables. A Heroku authorization can be generated with

```shell
heroku authorizations:create
```

Store the token at <https://app.circleci.com/settings/project/github/Lordnibbler/railsblog/environment-variables> and rotate it before its configured expiration.

### Lab operations telemetry

The Site Control Room works without provider credentials, but its New Relic and CircleCI panels need read-only server-side API credentials for live production data. Configure them as Heroku config vars; they are consumed by Rails and are never sent to the browser:

```shell
heroku config:set \
  NEW_RELIC_LICENSE_KEY=your_ingest_license_key \
  NEW_RELIC_USER_API_KEY=your_user_api_key \
  NEW_RELIC_ACCOUNT_ID=your_numeric_account_id \
  NEW_RELIC_APP_NAME=benradler.com \
  CIRCLECI_TOKEN=your_circleci_personal_api_token \
  CIRCLECI_BRANCH=master \
  --app benradler
```

`NEW_RELIC_LICENSE_KEY` activates the installed Ruby APM agent. The user API key and account ID let the control-room endpoint query NerdGraph for the last 30 minutes of response time, throughput, and errors. `NEW_RELIC_APP_NAME` must match the application name reported by `config/newrelic.yml`. `CIRCLECI_TOKEN` must be able to read project insights; the panel queries the `build_test_deploy` workflow for the configured branch.

Create or retrieve the New Relic ingest license and user keys from the New Relic API Keys screen. The numeric account ID is the value shown by the account selector or the `account` query parameter in a New Relic URL. For example, `account=898521` means `NEW_RELIC_ACCOUNT_ID=898521`. A UUID shown beneath a user or access-management identity is not the account ID. The user key must belong to a user who can query the selected account through NerdGraph.

CircleCI API v2 requires a personal API token. Create one under **User Settings → Personal API Tokens**, test it against `https://circleci.com/api/v2/me`, and store it on Heroku as `CIRCLECI_TOKEN`. Do not configure this particular token only as a CircleCI project environment variable: the production Rails process makes the Insights request, so the credential must be available to the Heroku app.

Once those config vars are present and a new dyno is running, both panels load automatically in production. They can be verified without exposing their credentials:

```shell
curl -s https://benradler.com/api/v1/operations

heroku config:get NEW_RELIC_APP_NAME --app benradler
heroku config:get NEW_RELIC_ACCOUNT_ID --app benradler
heroku config:get CIRCLECI_BRANCH --app benradler
```

The JSON response should report `connected: true` for both providers. New Relic metrics can initially be zero until the APM application has received traffic within the queried 30-minute window.

Enable Heroku runtime dyno metadata so the “Since deploy” clock and current release timestamp receive `HEROKU_RELEASE_CREATED_AT`, `HEROKU_RELEASE_VERSION`, and build metadata:

```shell
heroku labs:enable runtime-dyno-metadata --app benradler
heroku labs:enable runtime-dyno-build-metadata --app benradler
```

Heroku makes this metadata available on the next deployment. A restart alone might not populate it, so deploy a new release after enabling both Labs features. Do not manually set `HEROKU_*` variables.

The control room intentionally displays “metadata unavailable” during local development because a local process has no Heroku release. If production still shows that message after a new deployment, inspect the release metadata from a one-off dyno:

```shell
heroku run 'printenv HEROKU_RELEASE_CREATED_AT' --app benradler
heroku run 'printenv HEROKU_RELEASE_VERSION' --app benradler

heroku labs:info runtime-dyno-metadata --app benradler
heroku labs:info runtime-dyno-build-metadata --app benradler
```

`HEROKU_RELEASE_CREATED_AT` should return an ISO-8601 timestamp. If it is empty, confirm both Labs features are enabled and perform another deployment.

Recent deployment rows come from successful runs of CircleCI’s `build_test_deploy` workflow on the configured production branch. The panel shows the completion date and time, duration, branch, credits used, and CircleCI workflow ID. Because the deploy job is filtered to `master`, a successful workflow returned for that branch represents a successful production deployment. Current Heroku release metadata appears independently.

### Manual Deployments to Heroku via containers

Before every production image build, run `python3 bin/generate-test-inventory`
from the checkout. CircleCI runs this automatically before `heroku container:push`.
The generated `config/test_inventory.json` contains the control room's spec-file
count, example declaration count, and CI provider. It is ignored by Git and copied
into the image; `spec/` and `.circleci/` stay excluded. These are source counts,
not a report of executed or passing tests. Local development reads the source files
directly. Production builds fail if the inventory has not been generated.

```shell
# authenticate
heroku login
heroku container:login

# creates the container and pushes it to the heroku registry
python3 bin/generate-test-inventory
heroku container:push web -a benradler

# NOTE: you can override env vars if needed like so:
heroku container:push web --arg RAILS_ENV=production -a benradler

# releases this particular container onto the server
heroku container:release web -a benradler

# Production all in one command:
heroku login && heroku container:login && python3 bin/generate-test-inventory && heroku container:push web -a benradler && heroku container:release web -a benradler

# Staging all in one command:
heroku login && heroku container:login && python3 bin/generate-test-inventory && heroku container:push web -a benradler-staging && heroku container:release web -a benradler-staging
```

### Debugging

List recent release via:

```shell
heroku releases -a benradler
```

See any output from some release:

```shell
heroku releases:output v123 --app benradler # replace v123 with the release version
```

Tail release logs:

```shell
heroku logs --tail --dyno release --app benradler
```

## Architecture
This is a Rails app, deployed on Heroku.

### Persistence

#### postgresql
It uses Heroku Postgresql, configured via `DATABASE_URL` env var. In addition to application records, PostgreSQL stores the normalized Flickr photo catalog, its current display order, and cached vision-model composition readings used by the Composition Studio. The schema can be found in [db/schema.rb](db/schema.rb).

### Cron
It uses Heroku Scheduler add on to run two recurring jobs:

* `rails sitemap:refresh:no_ping`
  * runs daily to refresh the sitemap file for the site
  * the scheduler uses the no-ping task to skip obsolete search-engine pings; discovery uses robots.txt and Search Console.
* `rails flickr:sync`
  * runs daily to fetch all Flickr photos and atomically synchronize their metadata into PostgreSQL.
  * analyzes up to 20 photographs only when they have no stored composition analysis and `OPENAI_API_KEY` is configured. Existing paid results are retained even when the analysis version changes. Set `COMPOSITION_ANALYSIS_LIMIT` to tune that batch size and `OPENAI_COMPOSITION_MODEL` to override the default `gpt-5-mini` model.
  * each successful run assigns a new base display order. Gallery visits apply their own shuffle seed, carried through pagination to keep that visit’s order stable while the catalog is unchanged.
  * Flickr is fully fetched before the database transaction begins, so existing photos remain available if Flickr is unavailable or the fetch fails.
  * run this task once after the migration is first deployed to populate the initially empty `flickr_photos` table; subsequent refreshes are handled by Heroku Scheduler.

Run `rails flickr:analyze_compositions` to analyze the next pending batch without synchronizing Flickr. The API key is used only by this server-side task; model results and normalized overlay coordinates are saved in PostgreSQL, so page requests never call OpenAI or expose credentials.

To intentionally replace existing paid results, pass the explicit `force` argument to either task: `rails 'flickr:sync[force]'` or `rails 'flickr:analyze_compositions[force]'`. The configured batch limit still applies.

Move paid composition readings between databases without calling the model again:

```shell
# Export from the source database. The JSON includes a record count and SHA-256 checksum.
rails flickr:export_composition_analyses > /tmp/composition-analyses.json

# Import after the destination has the Flickr catalog and composition migration.
FILE=/tmp/composition-analyses.json rails flickr:import_composition_analyses
```

The importer matches rows by Flickr ID, rejects missing or duplicate IDs and modified payloads, and updates only composition-analysis columns in a transaction. It never invokes OpenAI.

Each persisted reading is bound to its Flickr ID and current analysis version. Its classifications receive image-scoped IDs and contain photograph-specific evidence plus normalized overlay geometry. The rubric currently covers twenty-four techniques, including perspective, abstraction, motion blur, light and shadow, silhouette, reflection, scale, occlusion, asymmetrical balance, and low/high camera angles. Existing stored readings are preserved when the rubric changes; they are only replaced by an explicit forced analysis run.


### CDN

#### Cloudflare
Cloudflare is used for DDoS protection, a basic cache, and CDN.

**NOTE**: Caching of .mp4 files is explicitly disabled in a custom page rule due to issues with Cloudflare changing HTTP 206 to 200, and causing Safari to not load .mp4 files. See [this issue in Cloudflare forums](https://community.cloudflare.com/t/mp4-wont-load-in-safari-using-cloudflare/10587/45) for more information.


#### Cloudfront
AWS Cloudfront creates a CDN distribution mirroring the website. The rails `ASSET_HOST` env var is set to cause asset helper functions to use the Cloudfront host instead of the main domain.


### Images
Images are stored on AWS S3 by way of ActiveStorage in Rails. There are [custom CDN routes defined](https://github.com/Lordnibbler/railsblog/blob/51c77571d72969f41760d5d00d511e4cc9de27c6/config/routes.rb#L72-L95), which allow for use of url helpers such as `cdn_image_url`.


### Email
Mailgun is used to send emails from the contact forms.

### HTTPS
Cloudflare provides HTTPS via Let's Encrypt. The Rails application layer is [configured to force an SSL connection](https://github.com/Lordnibbler/railsblog/blob/51c77571d72969f41760d5d00d511e4cc9de27c6/config/environments/production.rb#L52).

### Frontend
The frontend of the site is built using esbuild (via jsbundling-rails and propshaft).

The technologies used are:
* [turbo](https://turbo.hotwired.dev/)
  * for only loading portions of the page that change when browsing around the site
  * **NOTE** this is disabled for anchor links on the homepage as it causes breaking behavior. [more info here](https://github.com/Lordnibbler/railsblog/pull/130)
* [tailwindcss](https://tailwindcss.com)
  * for presentation of the site
* [alpine.js](https://alpinejs.dev/) and [alpine-magic-helpers](https://github.com/alpine-collective/alpine-magic-helpers)
  * for mobile navigation menu
* [boxicons](https://boxicons.com/)
  * for scalable vector graphic icons
* [marked.js](https://marked.js.org/)
  * for markdown to HTML rendering
* [photoswipe.js](https://photoswipe.com/)
  * for the beautiful gallery in the photography page
* [masonry.js](https://masonry.desandro.com/)
  * for keeping photos aligned in a clean grid in the photography page
* [infinite scroll](https://infinite-scroll.com/)
  * for loading batches of photos when scrolling in the photography page

### Testing
* [RSpec](https://rspec.info/) is used for [unit testing](spec/)
* [factorybot](https://github.com/thoughtbot/factory_bot) is used to make reusable [test objects](spec/factories)
* [VCR](https://github.com/vcr/vcr) is used for recording/playing back HTTP requests and responses in lieu of mocking
* [capybara](https://github.com/teamcapybara/capybara) + headless chrome ([Selenium](https://www.selenium.dev/)) is used for [feature testing](spec/features). Selenium Manager locates browser drivers when an explicit driver path is not configured.

### Static Code Analysis
* [guard](https://github.com/guard/guard) is used to automatically run unit tests and static code analysis tools during development
* [rubocop](https://github.com/rubocop/rubocop) is used to [enforce code style](.rubocop.yml)
* [brakeman](https://brakemanscanner.org/) is used to check for common security vulnerabilities

### Observability

#### NewRelic
For observing performance data about the rails application.

#### LogDNA
For observing stderr and stdout logs emitted by the rails application.

### Search indexing

Public canonical URLs use `https://benradler.com`, omit tracking/legacy query
parameters, and retain `page` for blog and photography pagination. Short blog
URLs canonicalize to dated permalinks. The gallery reshuffles on each fresh
visit and carries its seed through pagination to preserve that visit’s order.
Canonical URLs omit the shuffle seed.
