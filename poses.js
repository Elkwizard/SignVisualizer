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
const NECK = Vector3.origin;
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
const BIG_CIRCLE = new FlatCircle(
	FRONT, SHOULDER_WIDTH	
);
const SHOULDER_CIRCLE = new FlatCircle(
	onChest(1, 0, 5), FORE_ARM_LENGTH + HAND_LENGTH
);
const NEAR_CIRCLE = new FlatCircle(
	new Vector3(FRONT.x, FRONT.y, 0), SHOULDER_WIDTH * 0.65
);
const SMALL_CIRCLE_RADIUS = SHOULDER_WIDTH / 2;
const SMALL_CIRCLE_CENTER = FRONT.plus(Vector3.z(SMALL_CIRCLE_RADIUS));
const SMALL_CIRCLE = new FlatCircle(
	SMALL_CIRCLE_CENTER, SMALL_CIRCLE_RADIUS
);
const FRONT_OF_FACE = onHead(new Vector3(0, 0.3, 1), 1.2);
const HELD_UP = REST_ELBOW.minus(Vector3.y(FORE_ARM_LENGTH + HAND_LENGTH));

const reflect = Matrix4.scale(new Vector3(-1, 1, 1));

const drawBody = ({ left: leftArm, right: rightArm }) => {
	const torso = Prism.fromDimensions(
		SHOULDER_WIDTH, TORSO_HEIGHT, TORSO_THICKNESS
	).move(Vector3.y(TORSO_HEIGHT / 2));
	renderer.draw(TORSO_COLOR).prism(torso);

	renderer.draw(HEAD_COLOR).sphere(HEAD);
	
	const arrow = (a, b, color) => renderer.stroke(color, 0.5).arrow(a, a.plus(b.normalized.times(10)));
	for (const point of toDebug) {
		if (Array.isArray(point)) {
			const [a, b] = point;
			if (a.pointer) {
				// const wrist = {
				// 	position: a.position,
				// 	pointer: getPointerFacing(a),
				// 	thumb: getThumbFacing(a),
				// 	palm: getPalmFacing(a).inverse
				// };
				const wrist = getSimpleWristInfo(a, b);
				renderer.save();
				const handle = b ? x => reflect.times(x) : x => x;
				arrow(handle(wrist.position), handle(wrist.pointer), Color.RED);
				arrow(handle(wrist.position), handle(wrist.thumb), Color.LIME);
				arrow(handle(wrist.position), handle(wrist.palm.inverse), Color.BLUE);
				renderer.restore();
			} else {
				arrow(b, a, Color.BLUE);
			}
		} else {
			renderer.draw(Color.BLUE).sphere(point, 1);
		}
	}

	const drawArm = (pose, left) => {
		const localize = left ? reflect : Matrix4.identity();
		const local = transformWrist(pose, localize);
		const wristInfo = getSimpleWristInfo(local, left);

		renderer.save();
		arm(localize.times(SHOULDER), wristInfo);
		renderer.drawThrough(wristInfo.transform, () => {
			generalHand(pose.hand, left);
		});
		renderer.restore();
	};
	drawArm(leftArm, true);
	drawArm(rightArm, false);
};

const DEFAULT_POSE = {
	position: BY_SIDE,
	pointer: new Vector3(-0.1, 1, 0),
	roll: Math.PI,
	toElbow: Vector3.left,
	hand: HandPosition.FLAT
};