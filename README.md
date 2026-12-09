# Scrollback

<img width="1080" height="1350" alt="image" src="https://github.com/user-attachments/assets/c3727292-abe6-45a5-a601-857ec5d99598" />


Your year in the terminal, rewound. A letter from your shell, then a tape of
your most used commands, what set each month apart, your
muscle memory (what you type after what), your toolbox drawn to scale, typos,
alias ideas, the things it never brought up, a shell personality and a receipt.

Live at https://shell-wrapped.krishnassh.com

## Run

    python3 wrapped.py                    # finds your histories and opens the browser
    python3 wrapped.py ~/.bash_history    # or pick files

On Windows use `py wrapped.py`. Without Python, open `index.html` and drop your
history files on it, or read the demo. Your name in the letter is editable and
is remembered in your browser.

Reads zsh, bash, fish, PowerShell, nushell (plain text) and tcsh. The launcher
also reads aliases from your rc files, without running them.

## Share

Every slide has **Download** (a 1080×1350 PNG), **Copy** and **Post on X**. On phones the
share sheet opens with the picture. X's web composer cannot receive a picture
from a link, so on desktop the picture is copied to your clipboard: open X from
the prompt and paste. Nothing is posted for you.

## Privacy

Everything runs locally. The launcher listens on 127.0.0.1 only and needs a
random token to hand out your history. The slides show command names, plain-word
subcommands, `cd` targets and repeated lines made only of words and flags (for
alias ideas). Check before screenshotting. The receipt has only command names,
counts and your personality.

## Timestamps

Peak hour, calendar, streaks and the year filter need timestamps. fish records
them by default. To start recording:

    setopt EXTENDED_HISTORY      # zsh, in ~/.zshrc
    HISTTIMEFORMAT='%F %T '      # bash, in ~/.bashrc

## Deploy

Pushing to `main` runs the tests and deploys to Cloudflare through GitHub
Actions. The repository needs the secrets `CLOUDFLARE_API_TOKEN` and
`CLOUDFLARE_ACCOUNT_ID`.

## Test

    node --test

## Credits

Bundled fonts: Bricolage Grotesque and Martian Mono, SIL Open Font License
(see `fonts/`).
