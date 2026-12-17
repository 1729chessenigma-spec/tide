# Tide download page: Mac + Windows one-line installs (no Gatekeeper / SmartScreen warning)

Upload to the repo root: get.html, install.sh, install.ps1, Tide-Mac.zip   (replaces the earlier get.html, install.sh and Tide-Mac.zip)

Windows: the zip (about 150 MB) is too big for the site, so keep it on GitHub:
1. Repo -> Releases -> Draft a new release, tag "windows", attach Tide-Windows-1.1.0.zip, Publish.
2. Copy that file's address (right-click the attached file -> Copy link address). It looks like
   https://github.com/<you>/<repo>/releases/download/windows/Tide-Windows-1.1.0.zip
3. Edit get.html, the line  var WIN_URL = '';  and paste the address between the quotes. Commit.
The page then shows the Windows command:  $env:TIDE_URL='<address>'; irm <site>/install.ps1 | iex
