# TwitchcordSchedule

A self-hosted app that mirrors your Twitch stream schedule to Discord scheduled events. Only events the bot created are ever touched.


## Getting started

You need credentials from two places.

**Twitch:** at [dev.twitch.tv/console](https://dev.twitch.tv/console), register an application with the OAuth Redirect URL `http://localhost` and Category **Other**. Click **Manage**, then **New Secret**, and copy the **Client ID** and **Client Secret**.

**Discord:** at [discord.com/developers/applications](https://discord.com/developers/applications), create an application. On the **Bot** tab, click **Reset Token** and copy the **Bot Token**. Then under **OAuth2 → URL Generator**, tick these boxes, and open the generated URL to invite the bot to your server(s).

| Section | Tick |
| --- | --- |
| Scopes | `bot` and `applications.commands` |
| Bot Permissions | `Manage Events` and `View Channels` |

## Install on Unraid/Docker

In the Unraid **Docker** tab, click **Add Container**.

| Field | Value |
| --- | --- |
| Name | `TwitchcordSchedule` |
| Repository | `ghcr.io/sweevee1/twitchcordschedule:latest` |
| Network Type | `Bridge` |
| Port | Container `3000` → Host `3000` |
| Path | Container `/app/data` → Host `/mnt/user/appdata/twitchcordschedule` |
| Variable | `TWITCH_CLIENT_ID` = your Client ID |
| Variable | `TWITCH_CLIENT_SECRET` = your Client Secret |
| Variable | `DISCORD_BOT_TOKEN` = your Bot Token |

Open the dashboard at: `http://YOUR-SERVER-IP:3000`

The dashboard has no login. Keep it on your home network or behind a reverse proxy with authentication. Do not expose port 3000 directly to the internet.

### Docker Compose

```bash
git clone https://github.com/Sweevee1/TwitchcordSchedule.git
cd TwitchcordSchedule
cp .env.example .env   # fill in the three credentials
docker compose up -d
```

Then open [http://localhost:3000](http://localhost:3000).

## Add a Channel

1. Open the dashboard.
2. Type a Twitch username in **Twitch channels** and click **Add**.
3. Click a server in the sidebar. The bot links the channel to every server it is already in.
4. Adjust the templates, cover image and max events (default 5) for that server.

The first sync runs on the next 30-minute mark. To sync straight away, click **Sync now**.

## Templates

Use `{variable}` in event titles and descriptions:

| Variable | Value |
| --- | --- |
| `{title}` | Stream title |
| `{category}` | Game/category name |
| `{broadcaster}` | Broadcaster display name |
| `{user.twitch_url}` | `https://twitch.tv/username` |
| `{user.description}` | Twitch channel bio |
| `{event.start_time}` / `{event.end_time}` | Discord timestamp |

Timestamps accept a Discord style suffix, e.g. `{event.start_time:R}` for "in 2 hours". Valid styles are `t T d D f F R`. More variables, such as `{stream.title}`, `{game.name}`, `{user.__id__}` and `{game.__id__}`, are listed on the dashboard's variable reference page.

## Environment Variables

| Variable | Required | Description |
| --- | --- | --- |
| `TWITCH_CLIENT_ID` | Yes | From dev.twitch.tv |
| `TWITCH_CLIENT_SECRET` | Yes | From dev.twitch.tv |
| `DISCORD_BOT_TOKEN` | Yes | From discord.com/developers |
| `PORT` | No | Dashboard port (default `3000`) |
| `DB_PATH` | No | SQLite file path (default `/app/data/db.sqlite` in Docker) |
| `BASE_URL` | No | Label shown in the startup log only |

## Development

Requires Node.js 22.5+ (for the built-in `node:sqlite`).

```bash
npm install
cp .env.example .env   # fill in credentials
npm run dev
```
