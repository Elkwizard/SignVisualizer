const SHOULDER_WIDTH = ARM_LENGTH * 0.5;
const TORSO_HEIGHT = SHOULDER_WIDTH * 1.5;
const TORSO_THICKNESS = UPPER_ARM_WIDTH * 1.5;
const NECK_HEIGHT = TORSO_THICKNESS;
const HEAD_HEIGHT = SHOULDER_WIDTH * 0.6;
const HEAD = new Sphere(
	Vector3.y(-NECK_HEIGHT - HEAD_HEIGHT / 2),
	HEAD_HEIGHT / 2
);

const TORSO_COLOR = Color.WHITE;//ORANGE
const HEAD_COLOR = Color.WHITE;//GREEN

// places
const SHOULDER = Vector3.x(SHOULDER_WIDTH / 2);
const CHEST_Z_UNIT = KNUCKLE_WIDTH / 2;
const FRONT_Z = HAND_LENGTH / CHEST_Z_UNIT;
const BY_SIDE = new Vector3(
	SHOULDER_WIDTH / 2 + UPPER_ARM_WIDTH * 1.5,
	ARM_LENGTH * 0.96,
	PALM_HEIGHT
);
const BESIDE_HEAD = HEAD.position.plus(
	new Vector3(
		Number.avg([HEAD.position.x + HEAD.radius, SHOULDER.x]),
		HAND_LENGTH,
		HAND_LENGTH
	)
);
const FROM_FRONT = new Vector3(-1, -0.3, -0.3);
const REST_ELBOW = new Vector3(
	BY_SIDE.x,
	SHOULDER.y + UPPER_ARM_LENGTH,
	BY_SIDE.z
);

const HAND_DISTANCES = new Gradient([
	KNUCKLE_WIDTH * 2,
	HAND_LENGTH,
	SHOULDER_WIDTH,
	SHOULDER_WIDTH + ARM_LENGTH
].map(x => x / 2).map((v, i) => ({
	start: i,
	value: v
})));

class FlatCircle {
	constructor(position, radius) {
		this.position = position;
		this.radius = radius;
	}
	at(theta, z = 0) {
		const { x, y } = Vector2.fromAngle((1 - theta) * Math.PI, 0);
		return new Vector3(y, z, x)
			.times(this.radius)
			.plus(this.position);
	}
}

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
		Number.remap(z, -1, 1, 0, CHEST_Z_UNIT * 2) + TORSO_THICKNESS / 2
	);
};

const onHead = (v, r) => HEAD.position.plus(v.normalized.times(HEAD.radius * r));

const inDirection = (point, v, r) => point.plus(v.normalized.times(r));

const FRONT = onChest(0, 0, FRONT_Z);
const LARGE_CIRCLE = new FlatCircle(
	FRONT, SHOULDER_WIDTH * 0.75	
);
const SMALL_CIRCLE_RADIUS = SHOULDER_WIDTH / 2;
const SMALL_CIRCLE_CENTER = FRONT.plus(Vector3.z(SMALL_CIRCLE_RADIUS));
const SMALL_CIRCLE = new FlatCircle(
	SMALL_CIRCLE_CENTER, SMALL_CIRCLE_RADIUS
);
const FRONT_OF_FACE = onHead(new Vector3(0, 0.3, 1), 1.5);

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
		renderer.save();
		renderer.translate(this.position);

		const torso = Prism.fromDimensions(
			SHOULDER_WIDTH, TORSO_HEIGHT, TORSO_THICKNESS
		).move(Vector3.y(TORSO_HEIGHT / 2));
		renderer.draw(TORSO_COLOR).shape(torso);

		renderer.draw(HEAD_COLOR).sphere(HEAD);

		for (const point of toDebug)
			renderer.draw(Color.BLUE).sphere(point, 1);

		const renderArm = (pose, left) => {
			const localize = this.getTransform(left);
			const local = transformWrist(pose, localize);
			const wrist = getSimpleWristInfo(local, left);

			renderer.save();
			arm(localize.times(SHOULDER), wrist);
			renderer.drawThrough(wrist.transform, () => {
				generalHand(local.hand, left);
			});
			renderer.restore();
		};
		renderArm(leftArm, true);
		renderArm(rightArm, false);

		renderer.restore();
	}
}

const getSimpleWristInfo = ({ pointer, position, roll, toElbow }, left) => {
	if (left) roll = Math.PI - roll;
	
	pointer = pointer.normalized;
	const thumb = Vector3.up.cross(pointer).normalized.rotate(
		pointer.normalized.times(roll)
	);

	return getWristInfo(
		position, pointer, thumb,
		toElbow, left
	);
};

const transformWrist = (wrist, matrix) => {
	const normalMatrix = Matrix3.normal(matrix);

	return {
		...wrist,
		position: matrix.times(wrist.position),
		pointer: normalMatrix.times(wrist.pointer),
		roll: wrist.roll
	};
};

const DEFAULT_POSE = {
	position: BY_SIDE,
	pointer: new Vector3(-0.1, 1, 0),
	roll: Math.PI / 2,
	toElbow: Vector3.left,
	hand: HandPosition.FLAT
};