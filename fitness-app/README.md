# PixelPump

A personal, gamified bulking app. You care for a pixel-art fighter who grows when you do.

## What it does
- **Pixel fighter**: each muscle group (chest, back, shoulders, arms, legs, abs, calves) grows on the sprite as you log sets, and shrinks slowly if you skip it. Face changes with mood (hungry, tired, happy). Flex pose after workouts.
- **Snap your food**: take a photo and it becomes a pixel-art sprite in your "pantry". With an Anthropic API key (Me → Settings), the AI estimates calories and macros from the photo. Without one, use quick-add or type the numbers.
- **Real targets**: calories from your body stats (Mifflin-St Jeor + activity + a 400 kcal lean-bulk surplus), protein at 2 g/kg, and a weekly weigh-in check that tells you to add or remove calories based on your actual trend (goal: 0.25-0.5% bodyweight a week).
- **Training plan** for 2-6 days a week, with set-by-set logging. Tracks weekly hard sets per muscle (10 target, 15 for priority muscles) and flags lagging muscles.
- **Vitals** like a virtual pet: Fuel, Protein, Pump, Water, Mind, Energy (sleep).
- **Daily quests, XP, levels, coins, calorie streak**, and a shop for cosmetics (hats, chain, shades, belt, backgrounds).
- **Journal** with daily prompts and mood, **box-breathing meditation** timer, sleep log.
- **Reminders** for meals, training, journaling and weigh-ins.

All data stays on your phone (browser storage). Use Me → Settings → Export backup now and then.

## Run it
It's plain HTML/JS, no build step. It must be served over http(s), not opened as a file:

```
cd fitness-app
python3 -m http.server 8000
```
Then open http://localhost:8000.

**On your phone**: host the `fitness-app` folder on any static HTTPS host (GitHub Pages, Netlify Drop, Cloudflare Pages), open it, then "Add to Home Screen". It then works like an app, offline included (except the AI scanner).

## Notes
- Reminders fire while the app is open or recently used. Push notifications while the app is fully closed would need a small server.
- The API key is stored in your browser and sent only to Anthropic. Don't host a copy with your key built in.
