const FORE_ARM_LENGTH = PALM_HEIGHT * 3.4;
const UPPER_ARM_LENGTH = FORE_ARM_LENGTH * 1.2;
const ARM_LENGTH = FORE_ARM_LENGTH + UPPER_ARM_LENGTH;

const FORE_ARM_WIDTH = 3;
const UPPER_ARM_WIDTH = 4;
const SHOULDER_RADIUS = UPPER_ARM_WIDTH * 0.6;
const FORE_ARM_COLOR = Color.WHITE; //PURPLE
const UPPER_ARM_COLOR = Color.WHITE; //PURPLE

const clampToPlane = (dir, plane) => {
	// const z = plane.normal;
	// const x = z.normal.normalized;
	// const y = x.cross(z).normalized;
	// const w = z.times(plane.distance);

	// const mat = Matrix4.mul([
	// 	new Matrix4(x, y, z, w),
	// 	Matrix4.scale(10)
	// ]);

	// renderer.stroke(Color.PURPLE).polygon([
	// 	new Vector3(-1, -1, 0),
	// 	new Vector3(1, -1, 0),
	// 	new Vector3(1, 1, 0),
	// 	new Vector3(-1, 1, 0),
	// ].map(x => mat.times(x)));

	// const center = mat.times(Vector3.zero);

	// renderer.stroke(Color.ORANGE).arrow(
	// 	center,
	// 	center.plus(dir.times(30))
	// );

	const clamped = plane.center(Vector3.zero).closestPointTo(dir);

	// renderer.stroke(Color.RED).arrow(
	// 	center,
	// 	center.plus(clamped.times(30))
	// );

	// if (dir.dot(plane.normal) > 0)
	// 	return dir;

	if (!clamped.sqrMag)
		return clampToPlane(dir.inverse, plane);

	const diff = dir.minus(clamped).dot(plane.normal);
	const scaled = Math.max(diff, 0) ** 0.5;
	
	return clamped.plus(plane.normal.times(scaled)).normalized;
};

const getElbow = (shoulder, trueWrist, toElbow) => {
	const toWrist = trueWrist.minus(shoulder);
	const A = UPPER_ARM_LENGTH;
	const B = FORE_ARM_LENGTH;
	const L = toWrist.mag;
	const wristDir = toWrist.normalized;
	const projElbow = (A ** 2 - B ** 2 + L ** 2) / (2 * L);
	const altitude = Math.sqrt(Math.max(0, A ** 2 - projElbow ** 2));
	const elbowCenter = shoulder.plus(wristDir.normalized.times(projElbow));

	const refShoulder = shoulder.plus(Vector3.x(SHOULDER_RADIUS));
	const tri = new Triangle(
		refShoulder.minus(Vector3.y(1)).times(0.99),
		refShoulder,
		trueWrist
	);

	const restElbow = shoulder.plus(Vector3.y(UPPER_ARM_LENGTH));

	const planes = [
		tri.plane,
		new Plane(new Vector3(1, -0.2, 0).normalized, 0),
		new Triangle(
			trueWrist,
			shoulder,
			Vector3.zero
		).plane,
		new Plane(restElbow.minus(trueWrist), 0),
	];

	// renderer.stroke(Color.PURPLE).polygon([tri.a, tri.b, tri.c]);
	// renderer.stroke(Color.YELLOW).arrow(shoulder, shoulder.plus(planes.at(-1).normal.times(20)));

	// for (let i = 0; i < 10000; i++) {
	// 	const dir = Random.sphere();
	// 	if (planes.some(p => p.normal.dot(dir) < 0)) continue;
	// 	renderer.stroke(Color.RED, 0.01).line(trueWrist, trueWrist.plus(dir.times(20)));
	// }

	for (let i = 0; i < 3; i++) {
		for (const plane of planes)
			toElbow = clampToPlane(toElbow, plane);
	}

	// renderer.stroke(Color.BLUE).arrow(shoulder, shoulder.plus(toElbow.times(20)));
	const elbowDir = wristDir.cross(wristDir.cross(toElbow)).normalized;
	// ui.draw(Color.BLACK).text(Font.Arial20, elbowDir.toMaxed(3), scene.camera.lens.viewport.min);
	
	return elbowCenter.plus(elbowDir.times(-altitude));
};

// analytically solved the elbow constraint

const arm = (shoulder, wrist, left) => {
	// renderer.stroke(Color.ORANGE, 0.2).arrow(wrist.position, wrist.position.plus(wrist.toElbow.times(10)));
	const flip = left ? reflect : Matrix4.identity();

	// return 5;

	const trueWrist = getWristPosition(wrist);
	// const optimalElbow = trueWrist.plus(wrist.toElbow.times(FORE_ARM_LENGTH));
	// renderer.stroke(FORE_ARM_COLOR, FORE_ARM_WIDTH).line(trueWrist, optimalElbow);
	// renderer.stroke(UPPER_ARM_COLOR, UPPER_ARM_WIDTH).line(optimalElbow, shoulder);
	// return;

	let elbow;
	renderer.drawThrough(flip, () => {
		elbow = flip.times(
			getElbow(
				flip.times(shoulder),
				flip.times(trueWrist),
				flip.times(wrist.toElbow)
			)
		);
	});

	renderer.stroke(FORE_ARM_COLOR, FORE_ARM_WIDTH).line(trueWrist, elbow);
	renderer.draw(JOINT_COLOR).sphere(elbow, UPPER_ARM_WIDTH / 2);
	renderer.stroke(UPPER_ARM_COLOR, UPPER_ARM_WIDTH).line(shoulder, elbow);
	renderer.draw(JOINT_COLOR).sphere(shoulder, SHOULDER_RADIUS);
};