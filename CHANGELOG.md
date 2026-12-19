# Changelog

Notable changes to Skrubba. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and versions follow [Semantic Versioning](https://semver.org/). Each version is tagged `vX.Y.Z` in git, and the version is shown in the app's footer. How to release: [docs/DEPLOY.md](docs/DEPLOY.md#releasing-a-version).

## [Unreleased]

## [1.9.10] - 2026-12-19

### Security

- **semver updated to 7.8.6.** Earlier 7.x versions had a moderate vulnerability in how version ranges are read (GHSA-rfgr-cjwv-66j6). It is not part of the built app, so skrubba.app was not affected.

## [1.9.9] - 2026-12-19

### Fixed

- **Rows in Uppgifter keep keyboard focus.** When Uppgifter was opened right after Skrubba was pressed, the list could be redrawn and the chosen row lose focus, so Space did nothing. This came with 1.9.7.

## [1.9.8] - 2026-12-19

### Security

- **Vite updated to 8.3.8.** Earlier 8.3 versions had a critical vulnerability in the development server (GHSA-p4f5-76q4-ffq7). Vite only builds the app, so skrubba.app was not affected.

### Changed

- **The CSV timing test no longer fails on a busy machine.** It now reads enough rows to measure reliably. Nothing in the app changed.

## [1.9.7] - 2026-12-19

### Fixed

- **A word added while Skrubba waits is masked.** A word added to Egna ord or marked in the text while Skrubba waited for the model could be left in clear text in the result. Skrubba now masks again with the new words before it shows the result.
- **A document with the same text as the one in Din text shows its items.** Reading in a document whose text was already in Din text left the highlights and the list of items empty until the text was edited.
- **The restored text follows the kodnyckel.** When Skrubba was pressed again and a value in the kodnyckel changed spelling ("anna" became "Anna"), the text already in Avskrubba kept the old spelling. It is now updated.
- **A changed kodnyckel counts as not downloaded.** When a value in a downloaded kodnyckel changed spelling, Skrubba did not warn before the tab was closed, though the saved file had the old spelling. It now warns.

## [1.9.6] - 2026-12-06

### Changed

- **New footer signature.** The footer now reads "Skrubba är ett gratisverktyg från Prompt Agency." with a link to Prompt Agency's other free tools, the same signature as in Prompt Agency's other tools. Screen readers hear that both links open in a new tab.

## [1.9.5] - 2026-11-11

### Fixed

- **Document words are no longer taken for names.** "KALLELSE" or "Kallelse" at the top of a notice, and words like "Protokoll", "Dagordning" and "Faktura" standing alone, now stay as written.

## [1.9.4] - 2026-11-11

### Fixed

- **Names with letters from other languages are masked.** The model missed names like Petrović, Kovačević, Łukasiewicz and Ørsted; it now reads such letters as their base letter, so these names are found.
- **Names written in capitals are masked.** "KARL JOHANSSON" above an address was missed; lines written mostly in capitals are now also read in normal case, and what either reading finds is masked.
- **Fewer ordinary words masked.** Short words in capitals such as "OM", the table header "Roll", and English phrases like "join the call" are no longer taken for names.
- **Long texts are masked faster.** Thousands of lines no longer slow down more than the length of the text.

## [1.9.3] - 2026-10-30

### Changed

- **Vanliga frågor rewritten after the owner's review.** Fuller answers on how the text is handled, how to check that nothing is sent, and what Skrubba does not do.

## [1.9.2] - 2026-10-29

### Changed

- **The table timing test no longer fails on a slow build machine.** It warms up first and times the best of several runs. Nothing in the app changed.

## [1.9.1] - 2026-10-29

### Changed

- **The Så här funkar det video is re-recorded** for 1.9.0, so it shows the checkbox under Kopiera.

## [1.9.0] - 2026-10-29

### Added

- **Egna ord can be saved as a file and fetched next time.** "Spara ord" under the list downloads it as a text file, one word per line, and "Hämta ord" adds the words from such a file. Nothing is stored in the browser.
- **Kopiera asks the AI to keep the placeholders.** A line before the copied text, on by default and switched off with a checkbox beside Kopiera, so fewer answers come back with "Namn 1" instead of [NAMN_1].
- **"Kanske missat" in the Uppgifter window.** A folded list of capitalised words that nothing covers, with "Skrubba ord" on each row, so the read-through before copying has somewhere to start. Common words, acronyms and a lone word at the start of a sentence are left out.

## [1.8.8] - 2026-10-25

### Fixed

- **A card number with a wrong check digit is masked when labelled.** "Kortet 4571 1234 5678 9010" after an OCR misread is still the card; 13 to 19 digits after "kortnummer", "kortet" or "card number" are now hidden, as giro numbers and the org.nr already are.
- **Ny text after Visa exempel no longer leaves the example's word in Egna ord.** The user's own words still stay, as before.

## [1.8.7] - 2026-10-25

### Fixed

- **A bankgiro or plusgiro number with a wrong check digit is masked when labelled.** After an OCR error or a typo the number is still the account; "bankgiro 5050-1234" and "pg 12 34 56-7" are now hidden as the org.nr already was.
- **Less over-masking from the third probe round.** "nr" in "reg.nr WNR 229" is no longer an address, a company name no longer swallows ": 12 MSEK" after it, and "Senior", "Junior" and "Ägare" are titles, not names.

## [1.8.6] - 2026-10-25

### Fixed

- **The downloaded kodnyckel spells a value as Uppgifter does.** When a later text wrote a name with a capital, the panel showed "Anna" but the key file and Avskrubba kept the first spelling, "anna".
- **A word-list term written in lowercase in the text keeps its linked parts.** "aurora x" and "Aurora-lanseringen" became two unrelated items; they are one, [ORD_1], as with the term written as typed.

### Changed

- Smaller code: one regex-escaping helper, one text tidy-up pass for every document format, five exports nothing imported, two pass-through window components folded into the page, and a tooltip on a hidden layer that could never show.

## [1.8.5] - 2026-10-24

### Fixed

- **A crafted Word 97 file can no longer exhaust memory.** Its text pieces may overlap and repeat; the size cap is now checked piece by piece instead of after the whole text is built.
- **Large tables read in linear time.** Word, PowerPoint, OpenDocument, HTML and RTF tables of a hundred thousand rows took about 19 seconds, since the end of each row rescanned the whole text so far; now under a second.
- Reader failure paths have tests: repeated pieces, big tables, and pictures in a sheet or an OpenDocument body.

## [1.8.4] - 2026-10-24

### Fixed

- **The loading bar no longer runs from 100 back to 0 on a return visit.** The model's checksum was verified by reading the weights a second time through the same counted download, which also unpacked them twice. They are now checked as they arrive.
- **A slow first visit no longer leaves two copies of the model on the device.** When the offline cache took more than five seconds to take over, the model library kept its own unpacked copy beside the packed one. The next visit now removes it.
- **Moving the mouse over a long text no longer rebuilds every highlight.** The highlights are rebuilt only when the text, the items or a flash change, not on each pointer move, scan tick or message.
- **"Kopierat. N uppgifter skrubbade" counts like Uppgifter does.** A first name or a surname standing alone counted as an item of its own.
- **A second document dropped right after "Använd texten" keeps its window open.** The first window's closing event arrived late and shut the new one.

## [1.8.3] - 2026-10-24

### Fixed

- **The visit count can no longer carry anything but the page's own address.** The function behind `/api/event` now cuts the page address down to its path and `utm_*` tags and the referrer to its origin and path itself, instead of trusting that the page already did; a tampered request could pass a search string on to the statistics.
- **Ångra after joined line breaks puts the text back cleanly.** It restored the raw paste, with Windows line breaks the text box silently drops, so the highlights sat one character off per line.

## [1.8.2] - 2026-10-24

### Fixed

- **A hung model no longer leaves the app on "Skrubbar …" for good.** A part the model has not answered in 60 seconds is given up, the items the rules found stay on screen, a message says *Modellen svarade inte. Försök igen, eller ladda om sidan.* and the model is restarted in the background so the next press works.
- **A document that says `\constructor` or `&constructor;` reads cleanly.** An RTF control word, an HTML entity name or a file extension that happens to be a property every object has is no longer looked up as one, which put a function's source text into the document.
- **A line with a very long run of trailing spaces no longer stalls the reader.** A hundred thousand spaces at the end of a line took over 20 seconds to tidy, in documents and in pasted text; it is now one pass.
- **Pasting a text of more than about 150 000 lines no longer fails.** The paste cleanup computed the longest line in a way that overflowed the call stack.

## [1.8.1] - 2026-10-24

### Fixed

- **A company is no longer filed as a person's genitive.** "Philips" found as a company next to a person called "Philip" kept its own placeholder instead of being merged into the person, which gave the AI the company as a person and restored it as "Philip".
- **Restoring `[NAMN_2]s` for a name that already ends in s.** The answer read "Anderss"; it now reads "Anders", as the genitive is written in Swedish.
- **A name across a sentence-end cut in a long text.** The model reads a long text in parts, and a part ending after "Anna B. " was taken for a sentence end, so "Anna B. Karlsson" was read in two halves. Every cut but a paragraph break now overlaps the next part.

## [1.8.0] - 2026-10-23

### Changed

- **The feedback link invites every kind of error, and the email names the version.** The link under the text now reads *Blev något fel? Berätta.* and the email asks for an invented sentence that shows a miss or something hidden that should have stayed, with a line on why the real text must not be sent. The subject reads *Fel i Skrubba 1.8.0*, so a report can be tied to the release it came from.

### Fixed

- **Case, order, invoice, passport and parcel numbers without the word "nummer" are masked.** *Mål nr T 4455-23*, *order 2024-559871*, *Ärende #771203*, *Pass nr 87654321* and *Kolli 0037…* used to stay in the text. They now become *[REFERENSNUMMER_1]*. A count, a score or an amount after the same words, as in *mål 3* or *faktura 12 500 kr*, is left alone.
- **A stray small word no longer sticks to a name.** The model sometimes takes a name together with the word after it, as in *Låntagaren i* or *och Anna Berg*. Such function words and single letters are now cut off, so the term is one item instead of a pair plus thirty linked parts, as happened in a loan agreement read as PDF.
- **Fewer ordinary words are marked as organisations in formal documents.** In a loan agreement the model took *penningtvätt*, *terrorism*, *relevanta nationella myndigheter* and thirty other phrases for companies. In a document whose sentences start with a capital, a name, organisation or place with no capital letter in it is no longer marked, and neither is a list marker such as *ii*. A lowercase word stuck to the front of a company name, as in *lånevillkor InvestEU-garanti*, is cut off. Chats and short notes are unchanged, so a name written in lowercase there is still hidden.
- **A mark never runs across a line break.** The model sometimes reads two lines as one name, as in a heading followed by the next line's first word. Each line is now marked on its own.
- **Parts of a document are no longer addresses.** *Bilaga 3*, *sid 1* and *Version 2* used to become *[ADRESS_1]*, and so did the label *Dokument-ID* in front of a document number. A page number after *sid* is no longer a reference number either.
- **The roles in a signing log are not names.** *Initierare* and *Signerare* stay readable; the people next to them are hidden as before.
- **Only a capitalised word is linked as part of a longer name.** A lowercase word at the start of a phrase the model took for a company is an ordinary word and keeps its own placeholder.
- **A word the model mistakes once is no longer marked everywhere.** In a transcript with the speaker label *Elevens lärare (Emma)* repeated, the model took *Elevens* for a name in one place and every *Elevens* became *[NAMN_1]*. A single word found once, in a text where it occurs four times or more, is now marked in that one place only. Reported by a user.
- **The page is painted in its own fonts from the start.** On a slow connection the text used to appear in a stand-in font and move when the real fonts arrived.
- **Chat and social handles are masked.** *@karin*, *@anna.berg* and *@fjallbris_official* now become *[NAMN_1]*; *@channel* and *@here* do not.

## [1.7.0] - 2026-10-22

### Changed

- **Skrubba's address is skrubba.app.** The old address, skrubba.promptagency.se, redirects there. Visits are counted under the new name.

## [1.6.9] - 2026-10-22

### Added

- **A word out of a longer name gets a linked placeholder.** With *Volvo Cars* masked as *[ORGANISATION_1]*, *Volvo-fabriken* used to become *[ORGANISATION_2]-fabriken*, and the AI saw two unrelated companies. It now becomes *[DEL_ORGANISATION_1]-fabriken*, numbered like the full name, the way a first name alone becomes *[FÖRNAMN_1]*. The same goes for places, as *[DEL_PLATS_1]*, and for word-list terms, as *[DEL_ORD_1]*: *Havsvindsteamet* with *Projekt Havsvind* on the list. The key shows the row as *Del av namn*, and restore writes the compound back as it was.

## [1.6.8] - 2026-10-22

### Fixed

- **Job titles are no longer masked as companies.** *CFO*, *VD*, *ordf.* and *Controller* next to a name used to become *[ORGANISATION_1]*, so the AI could not tell who did what. Common titles now stay readable. The name and the company beside them are masked as before.

## [1.6.7] - 2026-10-22

### Fixed

- **Plain words next to a name are no longer masked with it in English text.** The model is trained on Swedish and used to take *Please call* or *joined the call* into the placeholder for the name beside them, so the AI lost those words. They now stay readable. Swedish text, names written in lowercase and particles such as *von* and *de la* are handled as before.

## [1.6.6] - 2026-10-22

### Fixed

- **Birth dates without a label are masked in the usual places.** A date right after a name, as in *Anna Berg, 1987-03-14* or *Erik Ek (*14/3-87)*, and the dates in a table column headed *Född* or *Födelsedatum* now become *[FÖDELSEDATUM_1]*. A date followed by a time, as in a log, is left alone.

## [1.6.5] - 2026-10-21

### Fixed

- **The last word of a word-list term is masked in compounds.** With *Projekt Havsvind* on the word list, *Havsvind-teamet* and *Havsvindsteamet* used to leak the name. They are now masked, with a placeholder of their own. *Havsvind* on its own is not; list it alone if the text uses it that way.

## [1.6.4] - 2026-10-21

### Fixed

- **Ordinary words are no longer hidden because a word-list term starts with them.** With *Projekt Fenix* on the word list, 1.6.2 masked *projektledaren* and *projektplanen* as *[ORD_2]ledaren* and so on. The first word of a term is now masked only in a hyphenated form, such as *Aurora-lanseringen*.

## [1.6.3] - 2026-10-21

### Fixed

- **Names written with a space between every letter are masked.** A PDF or a scanned text can give *A n d e r s  E k s t r ö m*. The language model now reads such words closed up, and the name is masked and restored as it was written.

## [1.6.2] - 2026-10-21

### Fixed

- **Places inside compound words are masked.** *Malmöbor*, *Stockholmskontoret* and *Skånetrafiken* used to stay in clear text when the place did not also stand alone. Swedish towns and provinces are now recognised at the start of such words, as *[PLATS_1]bor*. Surnames like *Lundgren* are left whole.
- **The first word of a product or company name is masked in compounds.** With *Zephyr 2* found, or *Aurora X* on the word list, *Zephyr-teamet* and *Aurora-lanseringen* used to leak the name. They are now masked, with a placeholder of their own.
- **A salary in a table is no longer taken for a postnummer.** Five digits in a table cell, such as *42000* under *Lön*, used to become *[POSTNUMMER_1]*. A postnummer before its town on a line is still masked.

## [1.6.1] - 2026-10-21

### Fixed

- **A company the language model takes for a person is shown as a company.** *Arla* in *Pitchen för Arla gick bra* used to become *[NAMN_1]*. It is now *[ORGANISATION_1]* when the text has it as a company elsewhere, when it starts a company name such as *Fjällbris Konsult AB*, or when it is a well-known company, and compounds such as *Arlaavtalet* are masked with it.

## [1.6.0] - 2026-10-21

### Added

- **Birth dates are masked.** A date right after *född*, *f.*, *födelsedatum* and similar, in any common form (*1987-03-14*, *14/3-87*, *14 mars 1987*), becomes `[FÖDELSEDATUM_1]`. Other dates are still left for the AI, and so is a birth year on its own.
- **Any labelled identifier is masked.** *Passnummer*, *diarienummer*, *anst.nr*, *medarbetar-id* and every other word ending in nummer, nr, id or kod used to need to be on a list; now any such label counts. *Box 1234* is masked as an address.

### Fixed

- **A company form no longer gets a placeholder of its own.** *Fjällbris Konsult AB* came out as *[ORGANISATION_1] [ORGANISATION_2]*, with *AB* in the key. It now reads *[ORGANISATION_1] AB*.
- **A phone number with the 00 exit code is a phone number.** *0046701234567* was masked as a personnummer.
- **Medication is no longer taken for an address.** *Sertralin 50 mg* and *Alvedon 500 mg x 3* used to become *[ADRESS_1]*, which hid what a healthcare text is about. A dose with no street name is left alone.

## [1.5.0] - 2026-10-21

### Added

- **The version in the footer links to what is new.** *Version 1.5.0* opens the release notes on GitHub, newest first, in a new tab.
- **The file window says when images were left out.** Skrubba does not read images, nor text in them. A Word, PowerPoint, Excel, OpenDocument or RTF file with a picture in its text, or a PDF with a scanned page among pages of text, now shows *Bilder och text i bilder togs inte med.* A logo in a header or a slide template does not count. Before, only a PDF that was all images said so.

### Fixed

- **H&M is masked.** A company name of initials joined by *&*, such as *H&M* or *AT&T*, used to stay in clear text. Shorthand like *R&D* and *Q&A* is left alone.

## [1.4.0] - 2026-10-21

### Changed

- **A surname on its own is linked to the full name.** In *Johan Lindqvist ringde. Lindqvist vill ha svar.* the second *Lindqvist* used to get a placeholder of its own, so the AI saw two people. It now becomes *[EFTERNAMN_1]*, numbered like *[NAMN_1]*, and restore writes *Lindqvist*. When two full names share the surname, it is left on its own, as before.

### Fixed

- **Personnummer split by a line break or a space are masked.** OCR and copy-paste can leave *730928-* on one line and *1231* on the next, or *8506 23-2381*. These used to stay in clear text.
- **Phone numbers and email addresses read out in a call are masked.** In a transcript, *noll sju noll två ett fyra sex fem åtta* and *pelle punkt johansson snabel-a outlook punkt com* used to stay in clear text.

## [1.3.1] - 2026-10-20

### Changed

- **The feedback email asks for an example.** *Missade Skrubba något? Berätta.* now opens an email that asks for a made-up sentence where Skrubba misses in the same way, and what kind of text it was. It still asks you not to send the real value or your text.
- **Dependencies.** TypeScript 7, React 19.3.1 and newer test tools. The app works the same.

### Fixed

- **Compound words no longer leak.** A word-list term, or a company or place the model found, is now also masked where it starts a longer word: *Fenixlanseringen* becomes *[ORD_1]lanseringen*, *Volvoavtalet* becomes *[ORGANISATION_1]avtalet*, and restore puts the name back. Word-list terms match in lowercase text too (*fenixlanseringen*). Before, these stayed in clear text.
- **Names on email header lines are masked.** *From: Jonas Falk* or *Till: Anna Berg <anna@…>* used to send the name in clear text, since the language model does not read a header as a sentence. Now the name is masked there and wherever it recurs.
- **Restore writes names the way names are written.** When a name appeared both as *kalle* and *Kalle*, restore wrote whichever came first everywhere. It now writes the capitalised form, and a word-list term as you typed it.
- **No stray bracket after restore.** When a masked word started right after a digit or letter (*18e våningen* masked as *18[ADRESS_2]*), restore left a "[" in the text. It now restores cleanly.
- **Uppgifter rows read the same to a screen reader as they look.** The value and the type in a row are kept apart by a space, so a voice command that says what is on screen hits the right row (WCAG 2.5.3).

## [1.3.0] - 2026-10-16

### Added

- **Progress on long texts.** While the language model reads a long text, *Letar efter namn och platser … 40 %* shows under the text, and *Skrubba* shows *Skrubbar … 40 %* while it waits, so it is clear the work goes on.

### Changed

- **Skrubba is faster on long texts.** It reuses the reading the model already did after the paste instead of starting over, and editing the text stops a reading that is no longer needed.
- **The copy shortcut on long texts.** Pressed before the text is scrubbed, when the reading then takes more than 3 seconds, it no longer fails with *Texten kunde inte kopieras*: the text is scrubbed, *Kopiera* gets focus and one more press copies.
- **Release checks.** The privacy tests (no request leaves the site, nothing is stored in the browser) never retry, so a leak that happens only sometimes blocks a release, and every other test that passed only on a retry is listed for checking.

## [1.2.1] - 2026-10-15

The app is the same as 1.2.0. This release exists because the release checks for 1.2.0 failed on two flaky tests, so 1.2.0 got no release page.

### Fixed

- **Release checks.** The deploy tests no longer hang when they close their test server, and a keyboard test in the Uppgifter window no longer races in Firefox.

## [1.2.0] - 2026-10-15

### Added

- **Documents.** Drop a PDF, Word, OpenDocument, RTF, Excel, PowerPoint, email (.eml, .msg) or web page file on the text, or choose one with *Välj fil*. A window, *Läs in dokument*, shows that the file is being read, then what was read and the start of the text, and nothing changes until *Använd texten*. The file is read in the browser and never uploaded. Comments, hidden parts and attachments are left out, and the window says so. In Skrubba a document starts a new kodnyckel, asking first like *Ny text*.

### Changed

- Text and CSV files saved in the old Windows encoding (windows-1252) now keep their å, ä and ö.

## [1.1.1] - 2026-10-14

### Added

- **Link previews.** Sharing the link on LinkedIn, Slack, Teams, Messenger or X shows the title, the description and a share image with the logo.

## [1.1.0] - 2026-10-14

Ready for the public announcement.

### Added

- **Anonymous visit counting** with Prompt Agency's self-hosted Plausible. One page view per load goes to Skrubba's own address, which passes it on; the browser still talks to no other server. No cookies, no stored IP address, and Do Not Track and Global Privacy Control are respected. A new question in *Vanliga frågor* explains it.
- **Labelled numbers.** A number right after *kundnummer*, *avtalsnummer*, *fakturanr*, *ref*, *anläggnings-ID* and similar labels becomes `[REFERENSNUMMER_1]`.
- **Report a miss.** *Missade Skrubba något? Berätta.* under the text opens an email to the maker with a short guide. The user's text is never put into it.

## [1.0.0] - 2026-10-12

The public launch at [skrubba.promptagency.se](https://skrubba.promptagency.se), with the source code open on GitHub.

### Added

- **Company names.** A name followed by AB, HB, Aktiebolag, Ltd, GmbH and similar is masked, and so is the same name wherever else it appears. The company form stays visible: "[ORGANISATION_1] AB".
- **Web addresses without https://**, such as "foretaget.se", and the domain of an email address where it appears on its own.
- **Swedish VAT numbers** (SE + organisationsnummer + 01).
- **A message when copying fails.** If the browser blocks the clipboard, Skrubba says so and how to copy the text by hand, instead of nothing.
- **Five new questions in *Vanliga frågor*:** what Skrubba finds, how to hide something it missed, what happens when the AI changes a placeholder, which AI services work, and what it costs.
- **Security headers** on the live site: the Content Security Policy also as a header, with framing by other sites blocked, plus `nosniff` and `no-referrer`.

### Changed

- **A first name comes back as a first name.** Where the text has "Johan" alone next to "Johan Lindqvist", the first name becomes `[FÖRNAMN_1]` (numbered like `[NAMN_1]`, so the AI knows it is the same person), and Avskrubba writes back "Johan", not the full name. The kodnyckel gets a *Förnamn* row for it.
- **Car registration numbers are masked** (ABC 123, ABC 12D). 0.9.0 listed them, but maskera's rule for them was still off.
- ***Vanliga frågor* is an accordion.** Every question starts closed, and opening one closes the one that was open.
- **Clearer labels.** Hovering a highlight says what it becomes and what a click does ("Namn blir [NAMN_1]. Klicka för att behålla."), and screen readers hear each row in *Uppgifter* as "Johan Lindqvist, namn, 3 gånger, skrubbas".
- **Copy reviewed** by the owner, including the page title, the help texts and the warning under the text.
- **Footer.** The credits link to maskera and KB-BERT, and "Källkod till Skrubba finns på Github" links to the repository.
- **Design.** The backdrop behind windows is a design token and darker in dark mode, and all spacing follows the design scale.

### Fixed

- **Return visits on Cloudflare Pages.** The host redirects `/index.html` to `/`, and the offline cache stored that redirect, which browsers refuse for a page load. The app shell is now fetched from `/`.

## [0.9.0] - 2026-10-12

First tagged version, before the public launch.

### Added

- **Skrubba (mask).** Swedish text is scanned as you type or paste. Names, places and organisations come from maskera's Swedish NER model (KB-BERT, q8), run in a Web Worker. Personnummer, samordningsnummer, organisationsnummer, phone numbers, email, addresses, postcodes, bank details, IBAN, card numbers, IP addresses, URLs, journal and registration numbers come from rules. Each value gets a stable placeholder like `[NAMN_1]`.
- **Your own words.** *Egna ord* hides a list of terms every time; selecting text hides it once. Both become `[ORD_n]`.
- **Review.** Highlights in the text, colour-coded by type with the type always named in text. Click a highlight, or use the *Uppgifter* window, to keep a word. Organisations are masked by default.
- **Avskrubba (restore).** Paste the AI's answer to put the real values back. Restoring tolerates placeholders the AI has changed, with suggestions to confirm and a note on placeholders that are not in the key.
- **Kodnyckel.** The placeholder → value list, in memory only. Download it as JSON and upload it later to continue a case. A warning before closing the tab with a key that has not been downloaded.
- **Ny text.** Starts over with a new text and a new kodnyckel, keeping *Egna ord*.
- **Pasting from a PDF.** Lines broken mid-sentence are joined and hidden PDF characters are fixed, with *Ångra* to get the text back as pasted.
- **A name found once is masked everywhere.** A proper noun the model finds in one place is also masked where it missed it.
- **Dropping a `.txt` or `.md` file** into either pane.
- **Help.** *Vanliga frågor*, and *Så här funkar det* with a captioned demo video.
- **Offline.** A service worker caches the app and the model after the first visit, with a kill switch (`SW_KILL=1`).
- **Light and dark themes**, keyboard shortcuts, and a layout that works down to 390 px. Checked against WCAG 2.2 AA with axe-core.
- **Privacy by construction.** No requests to any other origin (enforced by a Content Security Policy and tested), and no text stored in localStorage, sessionStorage, IndexedDB or cookies (tested).

[Unreleased]: https://github.com/promptagency/skrubba/compare/v1.9.10...HEAD
[1.9.10]: https://github.com/promptagency/skrubba/compare/v1.9.9...v1.9.10
[1.9.9]: https://github.com/promptagency/skrubba/compare/v1.9.8...v1.9.9
[1.9.8]: https://github.com/promptagency/skrubba/compare/v1.9.7...v1.9.8
[1.9.7]: https://github.com/promptagency/skrubba/compare/v1.9.6...v1.9.7
[1.9.6]: https://github.com/promptagency/skrubba/compare/v1.9.5...v1.9.6
[1.9.5]: https://github.com/promptagency/skrubba/compare/v1.9.4...v1.9.5
[1.9.4]: https://github.com/promptagency/skrubba/compare/v1.9.3...v1.9.4
[1.9.3]: https://github.com/promptagency/skrubba/compare/v1.9.2...v1.9.3
[1.9.2]: https://github.com/promptagency/skrubba/compare/v1.9.1...v1.9.2
[1.9.1]: https://github.com/promptagency/skrubba/compare/v1.9.0...v1.9.1
[1.9.0]: https://github.com/promptagency/skrubba/compare/v1.8.8...v1.9.0
[1.8.8]: https://github.com/promptagency/skrubba/compare/v1.8.7...v1.8.8
[1.8.7]: https://github.com/promptagency/skrubba/compare/v1.8.6...v1.8.7
[1.8.6]: https://github.com/promptagency/skrubba/compare/v1.8.5...v1.8.6
[1.8.5]: https://github.com/promptagency/skrubba/compare/v1.8.4...v1.8.5
[1.8.4]: https://github.com/promptagency/skrubba/compare/v1.8.3...v1.8.4
[1.8.3]: https://github.com/promptagency/skrubba/compare/v1.8.2...v1.8.3
[1.8.2]: https://github.com/promptagency/skrubba/compare/v1.8.1...v1.8.2
[1.8.1]: https://github.com/promptagency/skrubba/compare/v1.8.0...v1.8.1
[1.8.0]: https://github.com/promptagency/skrubba/compare/v1.7.0...v1.8.0
[1.7.0]: https://github.com/promptagency/skrubba/compare/v1.6.9...v1.7.0
[1.6.9]: https://github.com/promptagency/skrubba/compare/v1.6.8...v1.6.9
[1.6.8]: https://github.com/promptagency/skrubba/compare/v1.6.7...v1.6.8
[1.6.7]: https://github.com/promptagency/skrubba/compare/v1.6.6...v1.6.7
[1.6.6]: https://github.com/promptagency/skrubba/compare/v1.6.5...v1.6.6
[1.6.5]: https://github.com/promptagency/skrubba/compare/v1.6.4...v1.6.5
[1.6.4]: https://github.com/promptagency/skrubba/compare/v1.6.3...v1.6.4
[1.6.3]: https://github.com/promptagency/skrubba/compare/v1.6.2...v1.6.3
[1.6.2]: https://github.com/promptagency/skrubba/compare/v1.6.1...v1.6.2
[1.6.1]: https://github.com/promptagency/skrubba/compare/v1.6.0...v1.6.1
[1.6.0]: https://github.com/promptagency/skrubba/compare/v1.5.0...v1.6.0
[1.5.0]: https://github.com/promptagency/skrubba/compare/v1.4.0...v1.5.0
[1.4.0]: https://github.com/promptagency/skrubba/compare/v1.3.1...v1.4.0
[1.3.1]: https://github.com/promptagency/skrubba/compare/v1.3.0...v1.3.1
[1.3.0]: https://github.com/promptagency/skrubba/compare/v1.2.1...v1.3.0
[1.2.1]: https://github.com/promptagency/skrubba/compare/v1.2.0...v1.2.1
[1.2.0]: https://github.com/promptagency/skrubba/compare/v1.1.1...v1.2.0
[1.1.1]: https://github.com/promptagency/skrubba/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/promptagency/skrubba/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/promptagency/skrubba/compare/v0.9.0...v1.0.0
[0.9.0]: https://github.com/promptagency/skrubba/releases/tag/v0.9.0
