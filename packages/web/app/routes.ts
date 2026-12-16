import { index, layout, prefix, type RouteConfig, route } from "@react-router/dev/routes";

export default [
  layout("routes/app-layout.tsx", [
    index("routes/home.tsx"),
    route("stars", "routes/stars.tsx"),
    route("stars/:id", "routes/stars.$id.tsx"),
    route("memos", "routes/memos.tsx"),
    route("memos/:id/edit", "routes/memos.$id.edit.tsx"),
    route("memos/:id/star", "routes/memos.$id.star.tsx"),
    route("projects", "routes/projects.tsx"),
    route("projects/new", "routes/projects.new.tsx"),
    route("projects/:id", "routes/projects.$id.tsx"),
    route("tags", "routes/tags.tsx"),
  ]),
  route("login", "routes/login.tsx"),
  // actions専用ルート
  ...prefix("resources", [
    route("tags/create", "resources/create-tag.ts"),
    route("projects/create", "resources/create-project.ts"),
    route("stars/create", "resources/create-star.ts"),
    route("memos/create", "resources/create-memo.ts"),
    route("logout", "resources/logout.ts"),
  ]),
] satisfies RouteConfig;
