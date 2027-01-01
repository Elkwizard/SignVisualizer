const resolveWord = word => {
	console.warn(`Resolving '${word}'`);
	return word
		.split(/(?=[+`-])/g)
		.flatMap(piece => {
			piece = piece
				.replace("+", "")
				.capitalize();
			if (piece in DICTIONARY) {
				const def = DICTIONARY[piece];
				if (def instanceof Sign)
					return [def];
				return resolveWord(def);
			}
			const [sign, arg] = piece.split(":");
			if (sign in signs) {
				const value = signs[sign];
				return arg ? value(arg) : value;
			}
			console.error(`Missing '${piece}'`);
		});
};

const getWords = sentence => sentence
	.split(/\s+/g)
	.filter(Boolean)
	.map(x => {
		const end = x.slice(-1);
		let hold = 0;
		if (end in STOPS) {
			hold = STOPS[end];
			x = x.slice(0, -1);
		}
		return { seq: resolveWord(x), hold };
	});

const resolveSentence = sentence => getWords(sentence)
	.flatMap(word => word.seq);

const signSentence = sentence => {
	const steps = getWords(sentence)
		.flatMap(({ seq, hold }) => {			
			return seq.map((sign, i) => {
				let present = sign;
				if (i > 0 || seq.length === 1)
					present = present.for(present.duration * 0.5);
				if (i === seq.length - 1)
					present = present.PureThen.is.for(0.1 + hold);
				return { sign, present };
			});
		});
	selectedSign = steps.map(sign => sign.sign);
	signPresentation.set(selectedSign, steps.map(sign => sign.present));
};

const STOPS = {	
	"?": 0.5,
	",": 0.5,
	".": 0.7
};

const NEGATIONS = {
	"Hurt": "help-n",
	"Answer": "ask-n",
	"Start": "stop-n",
	"End": "start-n",
	"Effect": "cause-n",
	"Succeed": "fail-n",
	"Different": "same-n",
	"Wake": "sleep-n",
	"Fake": "real-n",
	"Whole": "part-n",
	"Fix": "break-n",
	"Last": "ordinal:1-n"
};

const NOUNS = {
	"Way-t": "Weight",
	"Question": "ask-t",
	"Water": "drink-t",
	"Book": "read-t",
	"Belief": "believe-t",
	"Gift": "give-t",
	"Game": "play-t",
	"Food": "eat-t",
	"Sound": "hear-t",
	"Song": "listen-t",
	"Class": "teach-t",
	"Lesson": "learn-t",
	"Memory": "remember-t",
	"Job": "work-t",
	"Message": "send-t",
	"Sight": "see-t",
	"Speed": "fast-ness",
	"Size": "big-ness",
	"Distance": "far-ness",
	"Pain": "hurt-ness"
};

const DICTIONARY = {
	"Me": "i",
	"Us": "we",
	"Is": "be",
	"Are": "be",
	"Am": "be",
	"Does": "do",
	"I'm": "i+am",
	"You're": "you+are",
	"We're": "we+are",
	"It's": "it+is",
	"That's": "that+is",
	"Could": "can-ed",
	"Were": "be-ed",
	"Was": "be-ed",
	"Did": "do-ed",
	"Went": "go-ed",
	"My": "i`s",
	"Mine": "i`ss",
	"Your": "you`s",
	"Yours": "you`ss",
	"Our": "we-`s",
	"Ours": "we-`ss",
	"Hers": "she-`ss",
	"`d": "would",
	"`s": "possessive",
	"`ss": "possessed",
	"Will": "after+tense",
	"-ed": "before+tense",
	"-ing": "now+tense",
	"-er": "subject",
	"-ers": "subjects",
	"-t": "object",
	"-n": "negation",
	"-ly": "adverbify",
	"-y": "characteristic",
	"-nt": "not",
	"-ness": "degree",
	"`ve": "have",
	"Isn't": "is-nt",
	"Aren't": "are-nt",
	"Won't": "will-nt",
	"Don't": "do-nt",
	"Couldn't": "could-nt",
	"Wouldn't": "would-nt",
	"Shouldn't": "should-nt",
	"Haven't": "have-nt",
	"Never": "not+ever",
	"Kinda": "kind+of",
	"Almost": "all+most",
	"Already": "all+ready",
	"Always": "all+way",
	"Anyway": "any+way",
	"Maybe": "may+be",
	"They": "pluralThey",
	"Another": "a+other",
	"Sometime": "some+time",
	"Sometimes": "some+time",
	...NEGATIONS,
	...NOUNS
};