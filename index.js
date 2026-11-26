title = `Sign Pictures`;

const positions = Object.values(HandPosition);
const TIME = 100;

scene.camera.position = new Vector3(0, -3, 60);
scene.camera.direction = Vector3.backward;

const circles = [
	[SMALL_CIRCLE, Color.SKY_BLUE],
	[BIG_CIRCLE, Color.ORANGE],
	[SHOULDER_CIRCLE, Color.LIME],
	[NEAR_CIRCLE, Color.MAGENTA]
];

// let wristRoll = new Animatable(0, 50);

// const sign = Sign.sequence(
// 	"the same thing".split(" ").map(word => signs[word.capitalize()])
// );

// const sign = Object.values(signs).at(-1);
// const sign = Sign.sequence([signs.Do, signs.Do, signs.Do, signs.Do]);
// const sign = Sign.sequence(Random.shuffle(Object.values(signs)).reverse());
// const sign = signs.Or;//Sign.sequence(Object.values(signs).map(x => x.times(3)).reverse());
const sign = Object.values(signs).at(-1).times(10);
// const sign = Sign.sequence([
// signs.Big,
// signs.Small,
// signs.More,
// signs.Less,
// signs.Sweep,
// signs.Other,
// signs.Same,
// signs.The
// ]);
// const sign = Sign.sequence([signs.This, signs.That, signs.The, signs.Other, signs.Thing]).times(10);
// const sign = Sign.sequence([signs.Many, signs.Few]);
// const sign = Sign.sequence(Object.values(signs).slice(-4).reverse());
// const sign = signs.Many;
// const sign = signs.Do.then(signs.Feel).then(signs.Do).times(10);
// const sign = Sign.sequence([
// signs.Love.for(0.4)
// signs.More,
// signs.Even,
// signs.Less,
// signs.Have,
// signs.Even,
// signs.Odd,
// // signs.Sense,
// signs.Big,
// signs.Small
// ]);

const renderedSign = Sign.sequence(
	[
		signs.empty,
		sign,
		signs.empty
	]
);

const allSigns = Object.entries(signs).map(([name, sign]) => ({
	name,
	sign: Sign.sequence([
		signs.empty, sign, signs.empty
	])
}));
const cellSize = Math.sqrt((width * height) / allSigns.length) * 0.9;
const signPlane = new Plane(Vector3.forward, 0);

const screenToWorld = screen => {
	const rayDirection = scene.camera.lens.getViewDirection(screen);
	return Geometry.rayCast(scene.camera.position, rayDirection, [signPlane]).hitPoint;
};

const worldSize = (center, axis) => {
	const toEdge = axis.times(cellSize / 2);
	const lo = screenToWorld(center.minus(toEdge));
	const hi = screenToWorld(center.plus(toEdge));
	return Math.abs(hi.minus(lo).dot(axis));
};

{
	let x = 0;
	let y = 0;
	for (const sign of allSigns) {
		const cellCenter = new Vector2(x, y).plus(cellSize / 2);
		sign.position = screenToWorld(cellCenter);
		const worldWidth = worldSize(cellCenter, Vector3.right);
		const worldHeight = worldSize(cellCenter, Vector3.down);
		sign.dimension = Math.min(worldWidth, worldHeight);
		sign.screen = new Vector2(x, y);

		x += cellSize;
		if (x + cellSize > width) {
			x = 0;
			y += cellSize;
		}
	}
}

const BOX_SIZE = ARM_LENGTH * 2 + SHOULDER_WIDTH;

intervals.continuous(time => {
	renderer.drawThrough(scene.camera, () => {
		scene.camera.position.z += Math.sign(mouse.wheelDelta) * 5;
		renderer.light(Color.GRAY).ambient();
		renderer.light(Color.GRAY).directional(new Vector3(-0.3, 1, -0.5).normalized);

		time *= 0.01;

		renderedSign.draw(time % renderedSign.duration);

		for (const { name, sign, dimension, position, screen: { x, y } } of allSigns) {
			ui.draw(Color.BLACK).text(Font.Arial20, name, x + 4, y + 4);
			ui.stroke(Color.BLACK).rect(x, y, cellSize, cellSize);

			renderer.save();
			renderer.translate(position);
			renderer.scale(dimension / BOX_SIZE);
			const angle = Math.sin(time) * 0.5;
			renderer.rotate(Vector3.y(angle));

			sign.draw(time % sign.duration);

			renderer.restore();
		}

		if (keyboard.pressed("r")) {
			const distance = scene.camera.position.mag;
			scene.camera.direction.rotateXZ(0.03);
			scene.camera.position = scene.camera.direction.times(-distance);
		}

		for (let n = 0; n < 2; n++) {
			for (const [circle, color] of circles) {
				const SAMPLES = 40;
				renderer.stroke(color, 1).polygon(Array.dim(SAMPLES).map((_, i) => {
					const point = circle.at(2 * i / SAMPLES);
					if (n === 1) return reflect.times(point);
					return point;
				}));
			}
		}

		// const index = ~~(time / TIME) % positions.length;
		// const nextIndex = (index + 1) % positions.length;
		// const getCompleteShape = inx => completeHandShape(
		// 	HAND_POSITION_SHAPES.get(positions[inx])
		// );
		// const a = getCompleteShape(index);
		// const b = getCompleteShape(nextIndex);
		// const t = Interpolation.smooth((time % TIME) / TIME);
		// const shape = lerp(a, b, t);

		// const left = keyboard.released(" ");

		// const shoulderPosition = new Vector3(-10, 0, 0);
		// const wristPosition = new Vector3(...mouse.screen.minus(middle), 0)
		// 	.times(0.1);
		// wristRoll.target = keyboard.pressed("w") ? 1 : 0;
		// const wrist = makeWristShape(
		// 	wristPosition, Vector3.up, Vector3.left.times(left ? 1 : -1).rotateXZ(wristRoll.value),
		// 	new Vector3(-1, 0.1, -0.3),
		// 	left
		// );

		// arm(shoulderPosition, wrist);

		// renderer.drawThrough(wrist.transform, () => {
		// 	generalHand(shape, left);
		// });

		// ui.draw(Color.BLACK).text(Font.Arial40, positions[nextIndex].name, 10, 10);
	});

	// for (let t = 0; t < 1; t += 0.001) {
	// 	const y = overshoot(t);
	// 	ui.draw(Color.BLACK).circle(
	// 		t * 100, y * 100, 3
	// 	);
	// }
}, IntervalFunction.AFTER_UPDATE);