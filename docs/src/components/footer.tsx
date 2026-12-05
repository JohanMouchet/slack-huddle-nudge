import { repositoryUrl } from "../links";

const authorUrl = "http://www.johan-mouchet.com/";

export function Footer() {
  return (
    <footer className="border-t border-black/5 px-6 py-8 text-center text-sm text-heading/70">
      Built by{" "}
      <a href={authorUrl} className="text-link underline">
        Johan Mouchet
      </a>
      <span aria-hidden="true"> · </span>
      <a href={repositoryUrl} className="text-link underline">
        Source on GitHub
      </a>
    </footer>
  );
}
