# Magpie

`pi-roam-magpie`

A native [Pi Roam](https://pi.dev/) model provider for a [Magpie](https://github.com/StrayDragon/x-magpie) gateway. It reuses `@x-magpie/core` for catalog fetching and tolerant parsing while using Pi Roam's own model picker, credential vault, streaming implementations, and prompt-cache settings.

## Install

```sh
pi-roam plugin install npm:pi-roam-magpie
```

Alternatively, open **Plugins → Add plugin** in Pi Roam and enter `npm:pi-roam-magpie`.

## Add a Magpie provider

Open a place's **Settings → + New → Model provider → Magpie** and enter:

- **Gateway address**: the gateway root, defaulting to `http://127.0.0.1:3425`. An address with or without a trailing `/v1` is accepted.
- **API**: `openai-responses` (the default), `openai-completions`, or `anthropic-messages`.
- **API key**: optional for a local gateway. Leave it empty to use Magpie's default key, `magpie`.

Finish signing in and choose **Make**. The plugin fetches `GET <gateway>/v1/models`, after which the models appear in Pi Roam's model picker. The provider's Settings face offers manual catalog refreshes, sign-in again, connection editing, and Pi Roam's native prompt-cache settings.

## Internationalization

The provider interface includes English (`en`) and Simplified Chinese (`zh-CN` and `zh-Hans`) translations. English is the default fallback. API identifiers, model IDs, and the Magpie brand name remain untranslated.

## Behavior and security

- The API key travels through Pi Auth and is stored in Pi's Secrets Vault. It never enters model definitions, page state, or ordinary configuration.
- The last usable model catalog is stored with its provider, so it remains available after a restart or while the gateway is temporarily unreachable.
- A held provider refreshes its catalog on activation and every four hours thereafter. If the first refresh fails without a cached catalog, it retries after 15 minutes. Catalog requests use ETag and 304 revalidation.
- Changing the gateway address or API clears the previous credential and catalog. A new sign-in is required for the new route, so a key is never sent to a destination other than the one for which it was entered.
- Requests use Pi's OpenAI Responses, OpenAI Completions, and Anthropic Messages implementations. The plugin does not maintain another streaming protocol stack.

## Develop locally

```sh
npm install --ignore-scripts
npm run format
npm run check
npm test
pi-roam plugin install /absolute/path/to/pi-roam-magpie
```

After editing, run `pi-roam apply` or choose **Apply** on the Plugins page.

Pi Roam is published as source. If the exact Pi Roam version declared in `devDependencies` is not yet available on public npm, follow the “Before Pi Roam is on npm, and against a checkout” section of Pi Roam's `docs/writing-plugins.md` to make a local release.

## Publish

```sh
npm publish --access public
```

The package follows Pi Roam's source-publishing convention and needs no build step. `@earendil-works/pi-roam` is a peer dependency, while `@x-magpie/core` is pinned to the tested version.

## Repository

- Plugin: <https://github.com/Caismis/pi-roam-magpie>
- Magpie and the shared core: <https://github.com/StrayDragon/x-magpie>

## Icon attribution

The Magpie provider icon is adapted from [LobeHub's `lobe-icons`](https://github.com/lobehub/lobe-icons), version 6.21.0, under the MIT License. See `THIRD_PARTY_NOTICES.md`.
