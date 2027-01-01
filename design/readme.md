# Design

The Design library provides building blocks for creating design systems.

## Document

This is an earlier design library, kept here for the Template System. The current design system is [`@tangible/ui`](https://design.tangible.one).

## Develop

Prerequisites: [Git](https://git-scm.com/), [Node](https://nodejs.org/en/) (version 18 and above) or [Bun](https://bun.sh)

### Install

The source is the `design` folder of the Template System repository. Clone the repository, and install dependencies.

```sh
git clone git@github.com:tangibleinc/template-system
cd template-system/design
npm install
```

### Develop

Start the Docusaurus script.

```sh
npm run start
```

It serves the `build` directory at http://localhost:3000/design. It also builds files (CSS/JS), then watches for changes to rebuild and reload the site. Press CTRL + C to stop.

### Build for production

Build and minify files for production.

```sh
npm run build
```
