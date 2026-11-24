const SHOULDER_WIDTH = ARM_LENGTH * 0.5;
const TORSO_HEIGHT = SHOULDER_WIDTH * 1.5;
const TORSO_THICKNESS = UPPER_ARM_WIDTH * 1.5;
const NECK_HEIGHT = TORSO_THICKNESS;
const HEAD_HEIGHT = SHOULDER_WIDTH * 0.6;

// places
const SHOULDER = Vector3.x(SHOULDER_WIDTH / 2);
const FRONT = new Vector3(0, TORSO_HEIGHT / 2, HAND_LENGTH * 2);

const TORSO_COLOR = Color.WHITE;//ORANGE
const HEAD_COLOR = Color.WHITE;//GREEN
const HAND_DISTANCES = new Gradient([
	KNUCKLE_WIDTH * 2,
	HAND_LENGTH,
	SHOULDER_WIDTH,
	SHOULDER_WIDTH + ARM_LENGTH
].map(x => x / 2).map((v, i) => ({
	start: i,
	value: v
})));

const atDistance = (coord, disp) => {
	const x = HAND_DISTANCES.sample(Math.abs(disp)) * Math.sign(disp);
	const result = FRONT.get();
	result[coord] += x;
	return result;
};

const onChest = (x, y, z = 0) => {
	return new Vector3(
		Number.remap(x, -1, 1, -SHOULDER_WIDTH / 2, SHOULDER_WIDTH / 2),
		Number.remap(y, -1, 1, 0, TORSO_HEIGHT),
		Number.remap(z, -1, 1, 0, KNUCKLE_WIDTH * 2) + TORSO_THICKNESS / 2
	);
};

class Body {
	constructor(position) {
		this.position = position;
	}
	getTransform(left) {
		const move = Matrix4.translation(this.position);
		const flip = Matrix4.scale(new Vector3(-1, 1, 1));

		return Matrix4.mulMatrices([
			...(left ? [flip] : []),
			move
		]);
	}
	draw(leftArm, rightArm) {
		const torso = Prism.fromDimensions(
			SHOULDER_WIDTH, TORSO_HEIGHT, TORSO_THICKNESS
		).move(Vector3.y(TORSO_HEIGHT / 2));
		renderer.draw(TORSO_COLOR).shape(torso);

		const headRadius = HEAD_HEIGHT / 2;
		const headOffset = Vector3.y(NECK_HEIGHT + headRadius);
		const headPosition = torso.middle
			.minus(Vector3.y(TORSO_HEIGHT / 2))
			.minus(headOffset);
		renderer.draw(HEAD_COLOR).sphere(headPosition, headRadius);

		leftArm.draw(this, true);
		rightArm.draw(this, false);
	}
}

const simpleWrist = (position, pointer, roll = 0) => {
	pointer = pointer.normalized;
	const up = Vector3.up;
	const thumb = up.cross(pointer).normalized.rotate(
		pointer.normalized.times(roll)
	);
	return makeWristShape(
		position, pointer, thumb, Vector3.left
	);
};

class ArmPose {
	static DEFAULT = ArmPose.create(
		HandPosition.FLAT,
		simpleWrist(
			new Vector3(
				SHOULDER_WIDTH / 2 + UPPER_ARM_WIDTH * 2,
				ARM_LENGTH * 0.96,
				0
			),
			new Vector3(-0.1, 1, 0).normalized,
			Math.PI / 2
		)
	);
	constructor(hand, wrist) {
		this.hand = hand;
		this.wrist = wrist;
	}
	transformed(matrix) {
		const normalMatrix = Matrix3.normal(matrix);
		return new ArmPose(this.hand, {
			position: matrix.times(this.wrist.position),
			pointer: normalMatrix.times(this.wrist.pointer),
			thumb: normalMatrix.times(this.wrist.thumb),
			toElbow: this.wrist.toElbow
		});
	}
	draw(body, left) {
		const localize = body.getTransform(left);
		const local = this.transformed(localize);
		const wrist = getWristInfo(local.wrist, left);
		renderer.save();
		arm(localize.times(SHOULDER), wrist);
		renderer.drawThrough(wrist.transform, () => {
			generalHand(local.hand, left);
		});
		renderer.restore();
	}
	static create(handPosition, wrist) {
		return new ArmPose(
			completeHandShape(HAND_POSITION_SHAPES.get(handPosition)),
			wrist
		);
	}
}

class Keyframe {
	constructor(duration, ease, pose) {
		this.duration = duration;
		this.ease = ease;
		this.pose = pose;
	}
	get uneased() {
		return new Keyframe(this.duration, t => 1 - this.ease(1 - t), this.pose);
	}
	withPose(pose) {
		return new Keyframe(this.duration, this.ease, pose);
	}
	for(duration) {
		return new Keyframe(duration, this.ease, this.pose);
	}
	static increasing(duration, pose) {
		return new Keyframe(duration, Interpolation.increasing, pose);
	}
	static smooth(duration, pose) {
		return new Keyframe(duration, Interpolation.smooth, pose);
	}
	static linear(duration, pose) {
		return new Keyframe(duration, Interpolation.linear, pose);
	}
}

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
	let totalTime = 0;
	let last = null;
	for (const keyframe of keyframes) {
		const t = (time - totalTime) / keyframe.duration;
		if (0 <= t && t < 1) {
			let toRender = keyframe.pose;
			if (last)
				toRender = lerp(last.pose, keyframe.pose, keyframe.ease(t));
			return toRender;
		}
		totalTime += keyframe.duration;
		last = keyframe;
	}
	return null;
};

const durationOf = keyframes => Number.sum(
	keyframes.map(frame => frame.duration)
);

const extend = (keyframes, duration) => {
	if (duration <= 0) return;
	keyframes.push(Keyframe.smooth(duration, ArmPose.DEFAULT));
};

const alignSequences = (left, right) => {
	const leftDuration = durationOf(left);
	const rightDuration = durationOf(right);
	const duration = Math.max(leftDuration, rightDuration);
	extend(left, duration - leftDuration);
	extend(right, duration - rightDuration);
};

const reverseSequence = keyframes => {
	return keyframes.toReversed().map(
		(frame, i) => frame.for(keyframes[i].duration)
	);
};