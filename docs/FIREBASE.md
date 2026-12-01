# Set up Firebase (database and accounts)

With this, saves are stored in the cloud and can be continued on any
computer. Everything is **free** (Firebase Spark plan). It takes about 10 minutes.

Until you do it, the game works as before, saving only in the
browser.

## 1. Create the project

1. Go to <https://console.firebase.google.com> with your Google account.
2. **Create a project** → give it a name (for example `pokesurvivor`). The project
   id is shown in the "Sign in with Google" window and cannot be changed later.
3. Google Analytics: **turn it off** (it is not needed, and that way there is no tracking).

## 2. Turn on accounts

1. Left menu → **Build → Authentication** → **Get started**.
2. **Sign-in method** tab:
   - **Email/password** → Enable → Save.
     (The game uses a name + password; internally it turns that into an
     internal email that nothing is ever sent to.)
   - **Google** → Enable → choose your support email → Save.

## 3. Create the database

1. **Build → Firestore Database** → **Create database**.
2. Location: one in Europe (for example `eur3` or `europe-southwest1`). It cannot be changed later.
3. Start in **production mode**.
4. **Rules** tab: delete whatever is there, paste **all** of
   [`firestore.rules`](../firestore.rules) from this project, and click **Publish**.

   These rules make it so each player can only read, write, and delete **their**
   save. Without them, anyone could touch everyone else's.

> **Pokémon Park, published parks:** they add three collections (`parkVisits`, `parkClaims`, `parkReports`) to these rules. Do not overwrite the rules you have live with this file: add only that block, as `docs/park-deploy-runbook.md` section 7 explains (`node tools/park_rules_block.js`).

### 3b. Realtime Database (rooms and multiplayer)

1. **Build → Realtime Database** → **Create database** → location
   **Belgium (europe-west1)** → locked mode.
2. **Rules** tab: paste the contents of [`database.rules.json`](../database.rules.json).
3. Copy the URL shown at the top (`https://...firebasedatabase.app`) and add it to
   `firebase-config.js` as `databaseURL: '...'`.

Faster, with the Firebase tool (uploads both databases' rules
and the ranking indexes at once):

```
npx firebase-tools deploy --only firestore,database --project YOUR-PROJECT
```

## 4. Connect the game

1. Top left, the gear ⚙ → **Project settings**.
2. Below, under **Your apps**, click the web icon **`</>`**.
3. Give it a nickname (for example `web`). Do **not** check Firebase Hosting. → Register app.
4. It shows you a `const firebaseConfig = { ... }` block. Copy what is between the braces.
5. Open [`js/core/firebase-config.js`](../js/core/firebase-config.js) and replace
   `G.FIREBASE_CONFIG = null;` with:

   ```js
   G.FIREBASE_CONFIG = {
     apiKey: "...",
     authDomain: "...firebaseapp.com",
     projectId: "...",
     storageBucket: "...",
     messagingSenderId: "...",
     appId: "...",
   };
   ```

   This data **is not secret**: Firebase designs it to live inside the website.
   What protects the saves is the rules from step 3.

## 5. Authorize the published site

**Authentication → Settings → Authorized domains → Add domain**:

- `jpter78.github.io` (if you publish on GitHub Pages)
- `localhost`, to test on your computer (new projects no longer include it).

Without this, "Sign in with Google" returns the _unauthorized domain_ error.

## 6. Recommended: restrict the key

At <https://console.cloud.google.com/apis/credentials> (same project), open the
**Browser key** → _Application restrictions_ → _Websites_ and add:

- `https://jpter78.github.io/*`
- `http://localhost:*`

That way nobody can use your key from another site.

## Test on your computer

The cloud only works if the game is opened from a server (not with a double-click):

```
python -m http.server 8000
```

and open <http://localhost:8000>. The start screen should show the
**Sign in with Google** button and the text _"Your save is stored in the cloud"_.
At the top right, next to your name, a **green** square means it is
saved in the cloud (yellow = saving, red = offline).

## Free-plan limits

Firestore: about 50,000 reads and 20,000 writes a day, and 1 GB of data.
The game is built to spend as little as possible (measured in the emulator):

| Action                                     | Reads                                       | Writes                             |
| ------------------------------------------ | ------------------------------------------- | ---------------------------------- |
| View one ranking tab                       | 1 (0 if you viewed it less than 10 min ago) | 0                                  |
| See your rank if you are not in the top 50 | 1 the first time in that browser            | 0                                  |
| Finish a run                               | ~3                                          | ~3–9 (only where you improve)      |
| Save the game                              | 1 every 30 s at most                        | 1 every 30 s at most               |
| Stay connected                             | 0                                           | 1 every 10 min (the "online" mark) |
| Open Friends or the room                   | 1 per friend (cached 1 min)                 | 0                                  |

How that is achieved:

- **Ranking**: each board has a summary document `lbs/{board}` with the
  top 50 (the rules check that each row matches a mark validated
  against cheating in `lb/{board}/e/{id}`). What was read is cached for 10 min in the
  browser. The Pokémon filter exists only on the all-time board.
- **Save**: the browser copy is saved immediately; the cloud receives
  what is pending at most every 30 s, and always when the tab is hidden or closed.
  If you play on two computers at once, it merges on sign-in and on upload.
- **Public profile**: after a run it is uploaded at most every 10 min.

Realtime Database: **100 connections at once** and 10 GB of download a month.
Only someone who is **in a room or a group run** connects (friends' "online"
status and invitations go through Firestore), so the limit of
100 only counts people playing in a group at that moment, not every
player. Group runs go directly between browsers and cost
nothing; only the ones that cannot connect directly pass through here (about 20–70 MB
per hour per player). If it ever runs short, Firebase simply
rejects operations until the next day (it charges nothing unless you yourself turn on
a paid plan).

## For developers: emulator

To test without touching the real project (needs Java 21):

```
npx firebase-tools emulators:start --project demo-ps --only auth,firestore,database
```

and in `firebase-config.js` use
`{ apiKey: 'demo', projectId: 'demo-ps', authDomain: 'demo-ps.firebaseapp.com', appId: 'demo', databaseURL: 'http://127.0.0.1:9000?ns=demo-ps-default-rtdb', emulator: true }`.
