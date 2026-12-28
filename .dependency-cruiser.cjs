const SOURCE = "^(packages|modules)/[^/]+/src";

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
