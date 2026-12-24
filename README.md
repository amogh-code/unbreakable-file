# Unbreakable File

Break a file into pieces. Lose some. Any few that are left make the whole file again. One script file, for any website.

**[Smash the plate](https://amogh-code.github.io/unbreakable-file/)** · [Wreck it](https://amogh-code.github.io/unbreakable-file/test.html) · [Plug it in](https://amogh-code.github.io/unbreakable-file/use.html)

```html
<script src="https://amogh-code.github.io/unbreakable-file/unbreakable.js"></script>
```

```js
const { pieces } = await Unbreakable.smash(file, { pieces: 14, lose: 6 });

// weeks later, with any 8 of them, in any order
const back = await Unbreakable.mend(whatIsLeft);

back.name;     // 'holiday.jpg'
back.blob();   // the same file, every byte checked
```

`smash`, `mend`, `look`, `refill`, `text`. [All of them, with an example you can edit](https://amogh-code.github.io/unbreakable-file/use.html). It works in Node too, with `require` or `import`.

## Before you use it

- Put the pieces in different places. If they are all in one folder, one accident takes them all.
- It hides nothing. A thief can read a piece. Lock the file first, then break it.
- 14 pieces that can lose 6 take 1.75 times the space of the file.
- The whole file has to fit in memory. For very large files use [par2](https://github.com/Parchive/par2cmdline).
- It's new and nobody else has reviewed it. Don't make it your only backup yet.

[Seven attacks that work, and what to do about each](https://amogh-code.github.io/unbreakable-file/test.html).

## What is inside

Known technique, made easy to plug in: Reed-Solomon erasure coding (Reed and Solomon, 1960). The extra pieces are byte for byte the ones that [klauspost/reedsolomon](https://github.com/klauspost/reedsolomon) makes, checked on 1,000 random sets.

Each piece is `label | codes | blocks | codes | label`. There is one short SHA-256 code for every block, so a scratch costs one block and not the whole piece, and a piece that was cut in half still helps. All the codes lead to one id for the file, so a forged piece can't join.

## Test

```sh
npm test                  # the 18 attacks and everyday use, 3 seconds
node test/deep.mjs        # the long runs, about a minute, writes results.json, needs Go
npm install && npm run serve
node test/pages.mjs       # every page and toy, needs Chrome and the line above
node tools/pictures.mjs   # takes the pictures again
```

MIT. Plates: The Metropolitan Museum of Art, public domain. Fonts: Modak, Anek Latin and Azeret Mono, SIL Open Font License. Details in [NOTICE.md](NOTICE.md).
