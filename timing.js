

const lerp = (a, b, t) => {
	if (typeof a === "number")
		return Number.lerp(a, b, t);

	if (a && typeof a === "object") {
		if (Array.isArray(a))
			return a.map((v, i) => lerp(v, b[i], t));

		const result = Object.fromEntries(
			Object.entries(a)
				.map(([key, v]) => [key, lerp(v, b[key], t)])
		);
		Object.setPrototypeOf(result, Object.getPrototypeOf(a));
		return result;
	}

	return t > 0.5 ? b : a;
};

const samplePose = (keyframes, time) => {
	let totalTime = keyframes[0].in;
	for (let i = 0; i < keyframes.length; i++) {
		const curr = keyframes[i];
		const next = keyframes[i + 1];
		if (!next || time < curr.in) return curr;

		const duration = curr.out + next.in;
		const t = (time - totalTime) / duration;

		if (t >= 1) {
			totalTime += duration;
			continue;
		}

		const easedT = Number.lerp(
			curr.ease(t),
			next.ease(t),
			t
		);

		return lerp(curr, next, easedT);
	}

	return null;
};

const getFrameDuration = frame => frame.in + frame.out;

const scaleFrameDuration = (frame, factor) => {
	return {
		...frame,
		in: frame.in * factor,
		out: frame.out * factor
	};
};

const getSequenceDuration = keyframes => Number.sum(
	keyframes.map(getFrameDuration)
);


const extend = (keyframes, duration) => {
	if (duration <= 0.0000001)
		return keyframes;
	
	let pose = DEFAULT_POSE;
	if (duration < 0.1 && keyframes.length)
		pose = keyframes.at(-1);

	const frame = {
		...pose,
		delay: true,
		in: duration / 2,
		out: duration / 2,
		ease: Interpolation.smooth
	};

	return [...keyframes, frame];
};

const isJustDelay = keyframes => keyframes.every(frame => frame.delay);

const alignSequences = (left, right) => {
	const leftDuration = getSequenceDuration(left);
	const rightDuration = getSequenceDuration(right);

	if (isJustDelay(left))
		return [extend([], rightDuration), right];
	
	if (isJustDelay(right))
		return [left, extend([], leftDuration)];

	const duration = Math.max(leftDuration, rightDuration);
	
	return [
		extend(left, duration - leftDuration),
		extend(right, duration - rightDuration)
	];
};

const getSequenceTiming = keyframes => {
	const durations = [0];
	for (const frame of keyframes) {
		durations[durations.length - 1] += frame.in;
		durations.push(frame.out);
	}
	return durations;
};

const overshoot = t => {
	const L = 1.1;
	const T = 0.8;
	if (t < T)
		return Number.lerp(
			0, L,
			Interpolation.smooth(t / T)
		);
	
	return Number.lerp(
		L, 1,
		Interpolation.smooth((t - T) / (1 - T))
	);
};