# Graphs and Tracks

Physics-education software by David Trowbridge (originally written in cT in the late 1980s).

- **Part I** (From Graphs to Motion) was reimplemented as a web app by Carlos Guimaraes in 2017; that code is preserved unchanged in [`legacy/`](legacy/).
- **Part II** (From Motion to Graphs) is a new web implementation, in this Angular (standalone components, signals) project, sharing the motion model with Part I.

## Run

```
npm install
npm start        # http://localhost:4200
npm test
npm run build
```

Pushes to the `angular-modern` branch are built and published to the `gh-pages` branch by `.github/workflows/deploy.yml`.
