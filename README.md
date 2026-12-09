# Scrollback

A letter from your shell about what you've been up to, then a story of your most used commands, your
muscle memory (what you type after what), your toolbox drawn to scale, typos,
alias ideas, the things it never brought up, a shell personality and a receipt.

## Run

    python3 wrapped.py                    # finds your histories and opens the browser
    python3 wrapped.py ~/.bash_history    # or pick files

On Windows use `py wrapped.py`. Without Python, open `index.html` and drop your
history files on it, or read the demo. Your name in the letter is editable and
is remembered in your browser.

Reads zsh, bash, fish, PowerShell, nushell (plain text) and tcsh. The launcher
also reads aliases from your rc files, without running them.

## Share

Every slide has **Download** (a 1080×1350 PNG) and **Post on X**. On phones the
share sheet opens with the picture. On desktop the picture is copied to your
clipboard and X's composer opens with the text filled in, so paste and post.
Nothing is posted for you.
