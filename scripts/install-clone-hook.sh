#!/bin/sh
# One-time, per computer: make every future `git clone` restore the owner's private docs repo automatically.
# Copies the template hook from private-docs/ into ~/.git-template and points init.templateDir at it.
# Refuses to overwrite an existing, different init.templateDir or post-checkout template hook.
set -e
SRC="$(git rev-parse --show-toplevel)/private-docs/git-template/hooks/post-checkout"
[ -f "$SRC" ] || { echo "run from a project that has private-docs/"; exit 1; }
CUR=$(git config --global --get init.templateDir || true)
DIR=${CUR:-"$HOME/.git-template"}
case "$DIR" in "~"*) DIR="$HOME${DIR#\~}" ;; esac
mkdir -p "$DIR/hooks"
if [ -f "$DIR/hooks/post-checkout" ] && ! tr -d '\r' < "$SRC" | cmp -s - "$DIR/hooks/post-checkout" && ! grep -q "Private-Docs" "$DIR/hooks/post-checkout"; then
  echo "A different post-checkout template hook already exists in $DIR/hooks - not overwriting."; exit 1
fi
tr -d '\r' < "$SRC" > "$DIR/hooks/post-checkout"; chmod +x "$DIR/hooks/post-checkout"
[ -n "$CUR" ] || git config --global init.templateDir "$DIR"
echo "installed: $DIR/hooks/post-checkout  (init.templateDir=$(git config --global --get init.templateDir))"
