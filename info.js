const META_DEFINITIONS = {
	"Take Word #":
		`Push the #th word of the guessed phrase`,
	"Hypernym":
		`Replace the last word with a more general one.
		When quoted, this sign pushes the sound “general”`,
	"Hyponym":
		`Replace the last word with a more specific one.
		When quoted, this sign pushes the sound “specific”`,
	"Synonym":
		`Replace the last word with a synonym`,
	"Reverse Roles":
		`Get → Give, Learn → Teach`,
	"Negation":
		`Big → Small, Love → Hate, Very → Slightly`,
	"Store #":
		`Put the last word into array slot #`,
	"Load #":
		`Replace with the word in array slot #`,
	"Tense":
		`Along with the previous time word, this gives the tense for a verb.
		[X][Before][Tense] is past tense of X
		[X][Now][Tense] is present progressive (-ing) tense of X
		[After][Tense] is just the word “will”`,
	"Ordinal #":
		`The ordinal number #, i.e. 1st, 2nd, 3rd`,
	"Occurrences #":
		`The time count #, i.e. once, twice, thrice`,
	"Possessive":
		`‘s (pretty much)`,
	"Possessed":
		`Short form of “ ‘s one”, roughly
		Examples: I → Mine, You → Yours, They → Theirs, She → Hers`,
	"Adverbify":
		`-ly (pretty much)`,
	"Subject":
		`Interpret the preceding verb sign as the word referring to its subject
		Similar to the -er suffix
		Examples: believe → believer and know → knower`,
	"Subjects":
		`Same meaning as [Subject], but the resulting noun is plural`,
	"Object":
		`Interpret the preceding verb sign as the word referring to its object
		Similar to the meaning of the phrase “the thing you ___”
		Examples: give → gift, believe → belief, know → knowledge, see → sight`,
	"Degree":
		`Interpret the preceding adjective sign as the word referring to a degree of that trait
		Similar to the -ness suffix
		Examples: big → size, old → age, kind → kindness, all → proportion`,
	"Characteristic":
		`Interpret the preceding noun sign as an adjective referring to things like that
		Similar to the meaning of the suffix “-y”
		Examples: sleep → sleepy, honestly these will all just be adding -y, you get it`
};

for (const [side, act] of [
	["Quote", "Start"],
	["Unquote", "Stop"]
]) {
	META_DEFINITIONS[side] = 
		`${act} interpreting signs as referring to the idea of the sign itself`;
	META_DEFINITIONS[`Phonetic ${side}`] = 
		`${act} interpreting signs as referring to their first phoneme (only consonants)`;
}

const SOUND_DEFINITIONS = {
	"Singular They": "They",
	"Plural They": "They",
	"Plural There": "There"
};

const SOUND_NOTES = {
	"There": "When followed by [Be], it is conjugated as “there is,” rather than “there are”",
	"Plural There": "When followed by [Be], it is conjugated as “there are,” rather than “there is”"
};

const getSimpleName = sign => getSignName(sign)
	.replace(/[^a-z# ]/ig, "")
	.trim();

const getMetaDefinition = sign => {
	return META_DEFINITIONS[getSimpleName(sign)];
};

const getSoundDefinition = sign => {
	const name = getSimpleName(sign);
	const sound = SOUND_DEFINITIONS[name] ?? name;
	return `Push the sound of the word “${sound}”\n${SOUND_NOTES[name] ?? ""}`;
};

const formatDefinition = def => def
	.trim()
	.split("\n")
	.map(line => line.trim())
	.join("\n");

const getDefinition = sign => {
	if (getSignName(sign) === "unknown") return "Unknown";
	return formatDefinition(
		getMetaDefinition(sign) ?? getSoundDefinition(sign)
	);
};