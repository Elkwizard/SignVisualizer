const lerp = (a, b, t) => {
	if (typeof a === "number")
		return Number.lerp(a, b, t);

	if (a && typeof a === "object") {
		if (Array.isArray(a))
			return a.map((v, i) => lerp(v, b[i], t));

		const result = a.get?.() ?? Object.fromEntries(Object.entries(a));
		for (const [key, vA] of Object.entries(a)) {
			const vB = b[key];
			result[key] = vA.constructor.lerp?.(vA, vB, t) ?? lerp(vA, vB, t);
		}
		
		Object.setPrototypeOf(result, Object.getPrototypeOf(a));
		return result;
	}

	return t > 0.5 ? b : a;
};


const lerpPoses = (a, b, t) => {
	const toTransform = a => Transform3D.fromRigidMatrix(getSimpleWristInfo(a, true).transform);
	const fromTransform = a => toSimpleWrist({
		position: a.position.get(),
		pointer: a.right,
		thumb: a.down,
		toElbow: Vector3.left
	});
	const to = a => ({
		...a,
		transform: toTransform(a),
	});
	const from = a => ({
		...a,
		...fromTransform(a.transform),
		toElbow: a.toElbow
	});

	return from(lerp(to(a), to(b), t));
};

const samplePose = (keyframes, time, handle = x => x) => {
	let totalTime = keyframes[0].in;
	for (let i = 0; i < keyframes.length; i++) {
		const curr = keyframes[i];
		const next = keyframes[i + 1];
		if (!next || time < curr.in) return handle(curr);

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

		return lerpPoses(handle(curr), handle(next), easedT);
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

const frameWithDuration = (frame, duration) => scaleFrameDuration(frame, duration / getFrameDuration(frame));

const getSequenceDuration = keyframes => Number.sum(
	keyframes.map(getFrameDuration)
);

const isJustDelay = keyframes => keyframes.every(frame => frame.delay);

const extendSequence = (keyframes, duration) => {
	if (duration <= 0.0000001)
		return keyframes;
	
	const last = keyframes.at(-1);

	if (last)
		return [...keyframes.slice(0, -1), {
			...frameWithDuration(last, getFrameDuration(last) + duration),
			// delay: true
		}];

	const frame = {
		...(last ?? DEFAULT_POSE),
		delay: true,
		in: duration / 2,
		out: duration / 2,
		ease: Interpolation.smooth
	};

	if (!last) frame.default = true;

	return [...keyframes, frame];
};

const clipSequence = (sequence, duration) => {
	const result = [];
	let totalTime = 0;
	for (const frame of sequence) {
		const end = totalTime + getFrameDuration(frame);
		if (end >= duration) {
			result.push(frameWithDuration(frame, duration - totalTime));
			break;
		}
		result.push(frame);
		totalTime = end;
	}
	return result;
};

const adjustSequenceDuration = (sequence, targetDuration) => {
	const duration = getSequenceDuration(sequence);
	if (targetDuration < duration)
		return clipSequence(sequence, targetDuration);

	return extendSequence(sequence, targetDuration - duration);
};

const alignSequences = (left, right) => {
	const leftDuration = getSequenceDuration(left);
	const rightDuration = getSequenceDuration(right);
	const leftDelay = isJustDelay(left);
	const rightDelay = isJustDelay(right);

	console.log({ leftDelay, rightDelay });

	let duration = Math.max(
		leftDelay ? -Infinity : leftDuration,
		rightDelay ? -Infinity : rightDuration
	);
	if (leftDelay && rightDelay)
		duration = Math.max(leftDuration, rightDuration);

	return [
		adjustSequenceDuration(left, duration),
		adjustSequenceDuration(right, duration)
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
	const T = 0.7;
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