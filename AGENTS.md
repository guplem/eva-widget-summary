# Summary

This repository is the Summary widget for Eva's home page: the weather now, the events that happen now and the events of the next hours, each with a countdown. It is made for the header slot at the right of Eva's greeting (`?size=header`, contract 4), and has a view for every grid size too. Read the widget contract first: https://github.com/guplem/eva/blob/main/docs/widgets.md. It says which files a widget has, how it talks to Eva, its sizes, its theme and the naming rules of its data. Never copy the contract into this repository: link it.

## What must not change

- **This repository is public, and holds no data of a person.** It holds only mock data for the tests and the demo. Never write a name of a private person, a real data value, a token or a home path.
- **Plain, standard web code.** HTML, JavaScript and CSS, with no framework and no build step. A browser loads the files as they are.
- **The widget talks to its host only through `fetch` to relative paths** of the contract: `config.json`, `eva/google-calendar/calendars.json`, `eva/google-calendar/events.json`, `eva/google-tasks/tasks.json`, `eva/location.json` and `eva/theme.css`. Its only host is `https://api.open-meteo.com`. It asks Eva to act only by the asks of contract 3 (`hello`, `chat`, `open`, by `postMessage` to the parent window, right after a tap).
- **The widget works outside Eva,** on GitHub Pages and with `npm start`, with the mock files at the same paths.

## Rules

- Never use an inline script or an inline style. Eva's Content Security Policy blocks them.
- Never rely on `localStorage`.
- Never rely on a form submit, also `<form method="dialog">`: Eva's sandbox blocks it. Handle each button with a `click` listener.
- When the widget changes a data file, keep the fields that it does not know.
- Each input that the widget writes has a JSON Schema in `schemas/`. Its field names follow the naming rules of the contract.
- Give each folder input a `default`: the folder where the data usually lives, by its path from the vault root, such as `Life/Health/Habits`. Eva offers it with one tap, and creates it when it is missing.
- A pull request that adds or widens a permission of `eva-widget.json` says so in its body: a new input, a write access, the location, or a host.
- Keep the mock files in line with the code: `config.json`, `eva/theme.css`, `example/location.json`, `example/google-calendar/` and `example/google-tasks/`. The mock events and tasks are made up, and sit around `2026-01-01T12:00:00`: the widget moves them to the current minute, so the demo always has one event in progress and two coming. A mock task moves by whole days, so its due day is today.
- Keep the logic in `summary.js` and `weather.js`, with no page and no network, so `tests/*.test.js` test it in Node. `main.js` loads and draws.
- The tasks never stop the calendar: with no tasks, Tasks off or the tasks failing, the events show, and a task with a time is a task that the widget cannot tell done.
- Each state has words: no Google login or Calendar off, the calendar failing, no location, the forecast failing. The widget never shows an empty strip.
- In the header strip, keep the right 64 px free: Eva's full-screen corner is 56 px high, almost the whole strip.
- Keep `tests/fills-screen.spec.js`: the widget fills the space that it gets, at every size.

## Checks

- `npm run check` runs every check: the format, the lint, the contract check (`npm run check:widget`) and the tests. CI runs the same checks as the "lint" and "test" jobs.
- `npm start` runs the widget at http://localhost:3000/. Add `?size=header`, `small`, `medium`, `large`, `tall`, `xlarge` or `full` to the address.
- The tests serve the widget on port 3140, and never reuse a server that already listens. Set `WIDGET_TEST_PORT` to test while another widget repository tests on the same computer.

## Skills

- To make any change, follow `.agents/skills/widget-change/SKILL.md`. It gives the steps of the change one at a time, with the pskill runner. When the runner cannot run, follow `.agents/skills/make-change/SKILL.md` instead, with the rules of this file.
- Before each commit, follow `.agents/skills/write-commit/SKILL.md`.
- To create an issue, follow `.agents/skills/create-issue/SKILL.md`.
- Before each rename, follow `.agents/skills/rename-symbol/SKILL.md`.
- To resume or stop a pskill run, follow `.agents/skills/pskill/SKILL.md`.

## Git and GitHub

- Branch from `origin/main` for each change.
- Open a pull request for each change, and turn on auto-merge for it with `gh pr merge --auto --merge`, with the person's GitHub login. A pull request merges only when CI is green.
- The commit prefixes pick the release version: `feat` raises the middle number, and `fix`, `perf`, `refactor` and `build` the last one. Mark a breaking change with `!`.
- After a merge to `main`, GitHub Pages shows the new version.
