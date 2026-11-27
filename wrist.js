const getWristPosition = wrist => wrist.position.minus(
	wrist.pointer.normalized.times(PALM_HEIGHT)
);

const transformWrist = (wrist, matrix) => {
	const normalMatrix = Matrix3.normal(matrix);

	return {
		...wrist,
		position: matrix.times(wrist.position),
		pointer: normalMatrix.times(wrist.pointer),
		roll: wrist.roll
	};
};

const normalizeAngle = angle => {
	const PI2 = Math.PI * 2;
	return (angle % PI2 + PI2) % PI2;
};

const getPalmFacing = wrist => getSimpleWristInfo(wrist, false).palm.inverse;
const getThumbFacing = wrist => getSimpleWristInfo(wrist, false).thumb;

const getWristInfo = ({ position, pointer, thumb, toElbow }, left) => {
	pointer = pointer.normalized;
	thumb = thumb.normalized;
	toElbow = toElbow.normalized;
	if (left) toElbow.y *= -1;

	const palm = pointer.cross(thumb).normalized;
	const rotate = new Matrix4(new Matrix3(
		pointer, thumb, palm
	));
	const translate = Matrix4.translation(position);
	const flip = Matrix4.rotation(Vector3.x(Math.PI));
	const transform = Matrix4.mul([
		translate,
		rotate,
		...(left ? [] : [flip])
	]);
	
	return {
		transform, position, pointer, thumb, palm,
		toElbow: Matrix3.normal(transform).times(toElbow.normalized),
		left
	};
};

const getSimpleWristInfo = (simple, left) => getWristInfo(
	fromSimpleWrist(simple, left), left
);

const fromSimpleWrist = ({ pointer, position, roll, toElbow }, left) => {
	if (left) roll = Math.PI - roll;
	
	pointer = pointer.normalized;

	const unrolledThumb = Vector3.up.cross(pointer).normalized;
	const thumb = unrolledThumb.rotated(pointer.times(roll));

	return { position, pointer, thumb, toElbow };
};

const toSimpleWrist = ({ position, pointer, thumb, toElbow }, left) => {	
	const unrolledThumb = fromSimpleWrist({
		pointer, position, roll: 0
	}).thumb;
	
	let roll = unrolledThumb.angleTo(thumb, pointer).dot(pointer.normalized);

	if (left) roll = Math.PI - roll;

	return { position, pointer, roll, toElbow };
};

const rotateWrist = (wrist, angle) => {
	const transform = Matrix4.rotation(angle).under(Matrix4.translation(
		getWristPosition(wrist)
	));
	const normal = Matrix3.normal(transform);
	
	const fullWrist = fromSimpleWrist(wrist, false);

	return {
		...wrist,
		...toSimpleWrist({
			position: transform.times(fullWrist.position),
			pointer: normal.times(fullWrist.pointer),
			thumb: normal.times(fullWrist.thumb),
			toElbow: fullWrist.toElbow
		}, false)
	};
};

const addRoll = (wrist, roll) => ({
	...wrist,
	roll: normalizeAngle(wrist.roll + roll),
	toElbow: wrist.toElbow?.rotatedYZ(-roll)
});

const addYaw = (wrist, yaw) => ({
	...rotateWrist(wrist, getPalmFacing(wrist).times(yaw)),
	toElbow: wrist.toElbow?.rotatedXY(-yaw)
});

const addPitch = (wrist, pitch) => ({
	...rotateWrist(wrist, getThumbFacing(wrist).times(pitch)),
	toElbow: wrist.toElbow?.rotatedXZ(-pitch)
});