const SOURCE = "^(packages|modules)/[^/]+/src";

const APP = "^apps/extension/src";

const TESTS = "(\\.test\\.tsx?$|/testing/)";

module.exports = {
  forbidden: [
    {
      name: "pure-domain",
      comment: "Domain imports only domain, @lambe/kernel and zod.",
      severity: "error",
      from: { path: `${SOURCE}/domain/` },
      to: {
        pathNot: [`${SOURCE}/domain/`, "^packages/kernel/src/", "node_modules/zod/", "^bun:test$"],
      },
    },
    {
      name: "application-imports-only-domain-and-kernel",
      comment: "Application imports only domain, application, @lambe/kernel and zod.",
      severity: "error",
      from: { path: `${SOURCE}/application/` },
      to: {
        pathNot: [
          `${SOURCE}/domain/`,
          `${SOURCE}/application/`,
          "^packages/kernel/src/",
          "node_modules/zod/",
          "^bun:test$",
        ],
      },
    },
    {
      name: "no-cross-module-import",
      comment:
        "A module never reaches another one: it declares the port it needs and the app wires it.",
      severity: "error",
      from: { path: "^modules/([^/]+)/" },
      to: { path: "^modules/", pathNot: "^modules/$1/" },
    },
    {
      name: "packages-never-import-modules-or-hosts",
      severity: "error",
      from: { path: "^packages/" },
      to: { path: "^(modules|apps|tools)/" },
    },
    {
      name: "modules-never-import-hosts",
      comment: "A module receives what the app owns through its ports.",
      severity: "error",
      from: { path: "^modules/" },
      to: { path: "^(apps|tools)/" },
    },
    {
      name: "hosts-import-through-exports",
      comment:
        "Apps and tools reach a package or a module by its name and exports, never by a path.",
      severity: "error",
      from: { path: "^(apps|tools)/" },
      to: { path: "^(packages|modules)/", dependencyTypes: ["local"] },
    },
    {
      name: "modules-import-packages-through-exports",
      severity: "error",
      from: { path: "^modules/" },
      to: { path: "^packages/", dependencyTypes: ["local"] },
    },
    {
      name: "only-exported-entry-points",
      comment: "A @lambe/* specifier that does not resolve is a deep or an undeclared import.",
      severity: "error",
      from: {},
      to: { path: "^@lambe/", couldNotResolve: true },
    },
    {
      name: "app-application-knows-no-screen-nor-browser",
      comment: "A use case of the app gets the page, the player and the worker through its ports.",
      severity: "error",
      from: { path: `${APP}/application/`, pathNot: TESTS },
      to: {
        pathNot: [
          `${APP}/application/`,
          `${SOURCE}/(domain|application)/`,
          "^packages/kernel/src/",
          "node_modules/zod/",
        ],
      },
    },
    {
      name: "app-shell-knows-no-feature",
      comment: "A feature adds itself to the shell, or the composition puts them together.",
      severity: "error",
      from: { path: `${APP}/presentation/shell/` },
      to: { path: `${APP}/presentation/`, pathNot: `${APP}/presentation/shell/` },
    },
    {
      name: "only-composition-builds",
      severity: "error",
      from: { path: `${APP}/(application|presentation|infrastructure)/`, pathNot: TESTS },
      to: { path: `${APP}/composition/` },
    },
    {
      name: "app-infrastructure-draws-nothing",
      severity: "error",
      from: { path: `${APP}/infrastructure/`, pathNot: TESTS },
      to: { path: `${APP}/presentation/` },
    },
    {
      name: "page-scripts-never-reach-a-model",
      comment: "A page script asks the worker, which checks the consent.",
      severity: "error",
      from: {
        path: "^apps/extension/entrypoints/(content|panels|youtube\\.content|youtube-timedtext\\.content)\\.ts$",
      },
      to: { path: "^modules/providers/src/infrastructure/", reachable: true },
    },
    {
      name: "react-only-in-presentation-and-panels",
      severity: "error",
      from: {
        path: "^apps/extension/",
        pathNot: [
          TESTS,
          `${APP}/presentation/`,
          `${APP}/composition/(options|panels)/`,
          "^apps/extension/entrypoints/options/",
        ],
      },
      to: { path: "node_modules/(react|react-dom)/" },
    },
    {
      name: "page-scripts-without-react",
      comment:
        "What a page, YouTube or the worker loads is .ts and reaches a component by its type only.",
      severity: "error",
      from: {
        path: [
          "^apps/extension/entrypoints/[^/]+\\.ts$",
          `${APP}/(application|infrastructure)/.*\\.ts$`,
          `${APP}/composition/([^/]+|(adapters|page|worker)/[^/]+)\\.ts$`,
          `${APP}/presentation/(pages|selection|captions|shell)/.*\\.ts$`,
        ],
        pathNot: [
          TESTS,
          "/(use-[^/]+|portal-container)\\.ts$",
          "^apps/extension/entrypoints/panels\\.ts$",
          `${APP}/presentation/captions/options/`,
          `${APP}/presentation/shell/options-page/`,
        ],
      },
      to: {
        path: ["\\.tsx$", "/(use-[^/]+|portal-container)\\.ts$", "node_modules/(react|react-dom)/"],
        dependencyTypesNot: ["type-only"],
      },
    },
    {
      name: "no-circular",
      severity: "error",
      from: {},
      to: { circular: true },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    exclude: { path: ["/dist/", "/\\.output/", "/\\.wxt/"] },
    tsPreCompilationDeps: true,
    combinedDependencies: true,
    enhancedResolveOptions: { exportsFields: ["exports"], conditionNames: ["import", "default"] },
  },
};
