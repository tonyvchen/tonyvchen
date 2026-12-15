#!/bin/sh
# Turn the resume PDF into the SVG that resume.html shows.
# An SVG is one small file that stays sharp on every screen, and it needs
# no PDF viewer script, so the Resume page loads fast even on slow wifi.
#
# When you replace Tony_Chen_Resume.pdf:
#   1. Install poppler once:   brew install poppler
#   2. Run from the repo root: sh tools/resume-svg.sh 2027-01-05   (any new date)
#   3. In resume.html, change the two "resume-OLD-DATE.svg" names and VERSION
#      to the new date, and delete the old SVG.
# A new file name means browsers and Cloudflare can't show a stale copy.
set -e
DATE="${1:?usage: sh tools/resume-svg.sh YYYY-MM-DD}"
pdftocairo -svg -f 1 -l 1 Tony_Chen_Resume.pdf "assets/img/resume-$DATE.svg"
echo "Wrote assets/img/resume-$DATE.svg"
