BlooBZ custom rows
==================
rows.json is a list of hand-picked rows. The app loads it (cached for 1 hour) and shows each row on Home.

Format
  {"rows":[{"id":"toprated","title":"Top Rated","shows":["Title 1","Title 2",{"t":"Title 3","p":"https://.../poster.jpg"}]}]}

- id "toprated", "movies" and "hiddengems" fill those three Home rows. Any other id adds a new row after Top Rated.
- A show is a title, or {"t": title, "p": poster link} (https only). The poster is optional.
- If the plugin's Home lists contain the show, its own card and poster are used. Otherwise the card shows just the title and searches the plugin when tapped.
- At least 3 shows per row, up to 40 shows per row, up to 12 rows.
- Where to put it: in your GitHub repo, for example bloobz-repo/rows.json. The app link is https://raw.githubusercontent.com/<account>/<repo>/<branch>/rows.json


Per plugin (app 5.83 and newer)
  {"plugins":{"anikoto":[{"id":"toprated","title":"Top Rated","shows":[...]},{"id":"hiddengems",...},{"id":"classics",...}]}}
- Each plugin id has its own lists. The app shows only the lists of the plugin that is selected; a plugin with no entry shows no custom rows.
- Custom rows show only titles the plugin has (checked by searching the plugin, remembered for a day). A row needs 4 titles to appear.
- Use 30 to 40 titles per list so every plugin finds enough matches.

Featured collections (app 5.85 and newer)
  "collections": [ { "n": "The Best\nIsekai Anime", "t": ["Re:Zero", "Overlord", ...] }, ... ]
- Shared by every plugin. "\n" in the name starts the second line of the card.
- The Featured row shows up to 10 collections in this order. A collection appears for a plugin when at least 3 of its titles are found there (Home first, then a quiet search, remembered for a day).
- Without this key the app uses the collections built into it.
