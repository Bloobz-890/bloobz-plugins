# BlooBZ Plugins

Provider plugins for the BlooBZ app, added one at a time. A plugin is listed here only after it passed the app's **Plugin test** on a real phone (Load, Home, Search, Details, Streams).

In the app: Settings > Repositories > the link to this repo's `repo.json`:
`https://raw.githubusercontent.com/Bloobz-890/bloobz-plugins/main/repo.json`

## Status

| Plugin | Status | Notes |
|---|---|---|
| Anikoto | works | API based, no site check |

Plugins are added to the table only after a phone test log with every step OK.

## Rules for every plugin
- The page never shows a human check to the user. If a site asks for one, the app passes it quietly in a hidden browser (`BZ.web` / `BZ.browse`); a plugin that cannot work that way is not added.
- Shared video hosts live in `lib/extractors.js` (Dailymotion, ok.ru, Rumble, VK, Doodstream, Streamtape, Voe, StreamWish, Filemoon, VidHide, LuluStream, Vidmoly, Emturbovid, Mp4Upload, MixDrop, Uqload, Sendvid, YourUpload). Edit it, then run `python3 build.py` to copy it into every plugin.
- Plugin format: `PLUGIN_FORMAT.md`.
| Animexin | v49 | Moved from the old repo; Home rows follow the site's list pages. Not yet tested on a phone |
| Donghua Stream | v14 | Same site theme as Animexin (donghuastream.org). Servers: Dailymotion, Rumble, Ok.ru. Not yet tested on a phone |
| HiAnime | v14 | First version (hianime.at). Not yet tested on a phone |
| Anichi | v12 | First version (AllAnime). Not yet tested on a phone; episode links may need more work |
| MovieBox | v25 | Moved here from the old plugin list, unchanged. Movies and series with Hindi and English dubs |
| KissKH | v10 | Moved here from the old plugin list, unchanged. K-drama, C-drama and Asian movies, SUB |
| Animesalt | v15 | Moved here from the old plugin list, unchanged. Hindi-dubbed anime and cartoons |
| Rare Toons India | v13 | Hindi-dubbed cartoons and anime (home rows, search, episodes; PixelDrain and MultiQuality streams) |
| AnimeKai | v14 | Sub and dub anime, several servers and subtitles |
| AniZone | v11 | Moved here from the old plugin list, unchanged. Anime with English subtitles |
| ReAnime | v29 | Plays the FlixCloud download files (sub and dub, hardsub) natively |
| TheMoviesFlix | v13 | Hindi and English movies and series from the download pages (new, untested) |
| HiCine | v8 | Bollywood and Hollywood movies and series in dual audio (new, untested) |
| Movy | v11 | Movies and TV shows with audio in many languages, many servers (new, untested) |
| Anime World India | v24 | Hindi, Tamil and Telugu anime and cartoons, many audio tracks in one stream (new, untested) |
| AnimeStream | v4 | Anime in many languages: Sub, Dub, Hardsub and subtitle files (new, untested) |
| GoTaku | v12 | Anime with hardsub and dub, trending and latest rows (new, untested) |
| MoviesDrive | v18 | Hindi dubbed, dual audio and English movies and series (new, untested) |

## Featured collections

`featured.json` holds the Featured cards on Home. `plugins.<plugin id>` is that plugin's own list; `"*"` is used by any plugin with no list of its own. Names use `\n` for a line break and carry no numbers ("The Best\nAction Anime"). A card only shows when at least 3 of its titles are found in the selected plugin.
