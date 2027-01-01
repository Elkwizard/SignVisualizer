const FINGER_WIDTH = 0.8;
const KNUCKLE_WIDTH = 1;
const KNUCKLE_SHRINK = 0.9;
const FINGER_SHRINK = 0.8;
const FINGER_LENGTHS = [
	[2.5, 1.8, 1.3],
	[2.6, 2, 1.3],
	[2.2, 2, 1.3],
	[1.3, 1.3, 1.3]
];
const MAX_FINGER_BEND = 1.8;
const MAX_BASE_FINGER_BEND = 1.8;
const THUMB_LENGTH = [2.5, 1.5];
const LONGEST_FINGER = Math.max(...FINGER_LENGTHS.map(Number.sum));;
const PALM_HEIGHT = LONGEST_FINGER;
const PALM_THICKNESS = 0.8;
const THUMB_OFFSET = PALM_HEIGHT - (Number.sum(THUMB_LENGTH) - 1);
const HAND_LENGTH = PALM_HEIGHT + LONGEST_FINGER;
const PALM_WIDTH = FINGER_LENGTHS.length * KNUCKLE_WIDTH;

const MIN_THUMB_EXTENSION = -0.3;
const MAX_THUMB_EXTENSION = -2.3;
const MAX_THUMB_BEND = 1.5;
const MAX_BASE_THUMB_BEND = 0.8;
const MAX_SPLAY = 1;

const JOINT_COLOR = Color.WHITE;//RED;
const PALM_COLOR = Color.WHITE;//LIME;
const FINGER_COLOR = Color.WHITE;//BLUE;

const completeHandShape = ({
	thumbAngle = -0.8,//Math.sin(intervals.frameCount * 0.01) * (Math.PI / 2),
	fingerBends = [0, 0, 0, 0],
	baseFingerBends = fingerBends.map(x => x * 0.5),
	thumbBend = 1,
	baseThumbBend = thumbBend * 0.5,
	thumbExtension = 0.3,//Math.sin(intervals.frameCount * 0.001),
	splay = 0
} = {}) => ({
	thumbAngle,
	fingerBends, baseFingerBends,
	thumbBend, baseThumbBend,
	thumbExtension,
	splay
});

const HandPosition = { };

HandPosition.BOARD = completeHandShape({
	thumbBend: 0,
	thumbExtension: 0,
	fingerBends: [0, 0, 0, 0]
});
HandPosition.FLAT = completeHandShape({
	thumbBend: 0,
	thumbExtension: 0,
	fingerBends: [0.05, 0.05, 0.05, 0.05]
});
HandPosition.TUCKED_THUMB = completeHandShape({
	baseThumbBend: 1,
	thumbExtension: 0
});
HandPosition.TIGHT_CURVE = completeHandShape({
	splay: -0.3,
	fingerBends: [0.6, 0.6, 0.6, 0.3],
	baseFingerBends: [0.1, 0.1, 0.1, 0.1],
	thumbBend: 0.8,
	thumbExtension: 0.8,
	thumbAngle: -0.5
});
HandPosition.CURVE = completeHandShape({
	...HandPosition.TIGHT_CURVE,
	fingerBends: [0.4, 0.4, 0.4, 0.3],
});
HandPosition.CONE = completeHandShape({
	splay: -0.5,
	fingerBends: [0.4, 0.4, 0.4, 0.4],
	thumbAngle: -1,
	thumbBend: 0.5,
	thumbExtension: 0.1
});
HandPosition.CLAW = completeHandShape({
	splay: 1,
	fingerBends: [0.6, 0.6, 0.6, 0.6],
	baseFingerBends: [-0.2, -0.2, -0.2, -0.2],
	thumbExtension: 0.5,
	baseThumbBend: -0.2
});
HandPosition.DOUBLE_POINT = completeHandShape({
	splay: -0.2,
	fingerBends: [0, 0, 1, 1]
});
HandPosition.FIST = completeHandShape({
	fingerBends: [0.9, 0.85, 0.8, 0.7],
	baseFingerBends: [1, 1, 1, 1],
	thumbBend: 1
});
HandPosition.CLAP = completeHandShape({
	...HandPosition.FIST,
	baseFingerBends: [1.5, 1.5, 1.5, 1.5],
	fingerBends: [0.2, 0.2, 0.2, 0.2],
});
HandPosition.QUOTE = completeHandShape({
	...HandPosition.FIST,
	fingerBends: [0.5, 0.5, 0.8, 0.7],
	baseFingerBends: [0, 0, 1, 1],
	splay: 1
});
HandPosition.CIRCLE = completeHandShape({
	fingerBends: [0.75, 0.75, 0.7, 0.5],
	splay: -1,
	thumbBend: 0.5,
	baseThumbBend: 1,
	thumbAngle: -1,
	thumbExtension: 0.6
});
HandPosition.F = completeHandShape({
	fingerBends: [0.6, 0.6, 0.1, 0.1],
	baseFingerBends: [0, 0, 0.9, 0.9],
	thumbBend: 0,
	thumbExtension: 0
});
HandPosition.THUMBS_UP = completeHandShape({
	fingerBends: [0.9, 0.85, 0.8, 0.7],
	baseFingerBends: [1, 1, 1, 1],
	thumbBend: 0,
	thumbExtension: 0.5,
	thumbAngle: -0.5
});
HandPosition.CROSSED = completeHandShape({
	splay: -0.7,
	fingerBends: [0, 0, 1, 1]
});
HandPosition.CUP = completeHandShape({
	splay: -0.5,
	fingerBends: [0.3, 0.3, 0.3, 0.3],
	baseFingerBends: [0.3, 0.3, 0.3, 0.3],
	thumbBend: 0.3,
	thumbExtension: 0.1
});
HandPosition.SMALL_CUP = completeHandShape({
	splay: -0.5,
	fingerBends: [0.45, 0.45, 0.45, 0.3],
	baseFingerBends: [0.45, 0.45, 0.45, 0.45],
	thumbBend: 0.3,
	thumbExtension: 0.1
});
HandPosition.PINCH = completeHandShape({
	fingerBends: [0.5, 0.85, 0.8, 0.7],
	baseFingerBends: [0.5, 1, 1, 1],
	thumbBend: 1,
	thumbExtension: 0.5,
	thumbAngle: -0.5
});
HandPosition.UNPINCH = completeHandShape({
	fingerBends: [0, 0.85, 0.8, 0.7],
	baseFingerBends: [0, 1, 1, 1],
	thumbBend: 0,
	thumbExtension: 0.7,
	thumbAngle: -0.5
});
HandPosition.MITTEN = completeHandShape({
	splay: -0.2,
	fingerBends: [0, 0, 0, 0],
	baseFingerBends: [0, 0, 0, 0],
	thumbBend: 0.5,
	baseThumbBend: 0,
	thumbExtension: 0.4,
	thumbAngle: -0.5
});
HandPosition.WEAK_POINT = completeHandShape({
	splay: 1,
	fingerBends: [0.3, 1, 1, 1]
});
for (let i = 0; i <= 5; i++) {
	HandPosition[`NUMBER_${i}`] = completeHandShape({
		splay: 1,
		fingerBends: Array.dim(4).map((_, j) => j < i ? 0 : 1),
		thumbBend: i === 5 ? 0 : undefined
	});
	
	const TAPPED = 0.2;
	const tapBends = Array.dim(4).map((_, j) => 3 - j < i ? TAPPED : 0);
	HandPosition[`TAP_${i}`] = completeHandShape({
		splay: 1,
		fingerBends: tapBends,
		thumbBend: 0,
		thumbBend: i === 5 ? TAPPED : 0
	});
}
HandPosition.UNFOLD = completeHandShape({
	thumbExtension: 0.7,
	thumbBend: 0,
	baseThumbBend: 1
});
HandPosition.FOLD = completeHandShape({
	...HandPosition.UNFOLD,
	thumbExtension: 0.5,
	baseFingerBends: [0.7, 0.7, 0.7, 0.7],
	fingerBends: [0.2, 0.2, 0.2, 0.2],
	thumbExtension: 0.5,
});
HandPosition.PHONE = completeHandShape({
	...HandPosition.UNPINCH,
	fingerBends: [0.9, 0.85, 0.8, 0],
	baseFingerBends: [1, 1, 1, 0],
	thumbExtension: 0.3,
	splay: 1
});
HandPosition.INTERLEAVE = completeHandShape({
	splay: 1,
	baseFingerBends: [0.6, 0.6, 0.6, 0.6],
	fingerBends: [0.9, 0.9, 0.9, 0.6]
});
HandPosition.CONE = completeHandShape({
	...HandPosition.FOLD,
	baseFingerBends: [0.8, 0.8, 0.8, 0.8],
	fingerBends: [0.5, 0.5, 0.5, 0.5],
	thumbBend: 0.2
});

const generalHand = (shape = {}, left) => {
	const {
		thumbAngle,
		fingerBends,
		baseFingerBends,
		thumbBend,
		baseThumbBend,
		thumbExtension,
		splay
	} = completeHandShape(shape);

	const leftSign = left ? -1 : 1;

	renderer.save();

	const color = left ? Color.RED : Color.LIME;
	const PALM_COLOR = Color.lerp(
		color, Color.WHITE, 0.5
	);
	const FINGER_COLOR = Color.lerp(color, Color.WHITE, 0.8);
	const JOINT_COLOR = Color.WHITE;
	
	const finger = (baseAngle, angle, ...lengths) => {
		let point = Vector3.zero;
		let totalAngle = baseAngle;

		let fingerWidth = FINGER_WIDTH;
		let knuckleWidth = KNUCKLE_WIDTH;

		for (const length of lengths) {
			const end = point.plus(Vector3.x(length).rotateXZ(totalAngle));

			renderer.draw(JOINT_COLOR).sphere(point, knuckleWidth / 2);
			renderer.stroke(FINGER_COLOR, fingerWidth).line(point, end);

			point = end;
			totalAngle += angle;
			knuckleWidth *= KNUCKLE_SHRINK;
			fingerWidth *= FINGER_SHRINK;
		}
	};

	// palm
	const centeredPalm = Prism.fromDimensions(
		PALM_HEIGHT, PALM_WIDTH, PALM_THICKNESS
	);
	const palm = centeredPalm.move(new Vector3(
		PALM_HEIGHT / 2, centeredPalm.height / 2, 0
	));
	renderer.translate(new Vector3(-PALM_HEIGHT, -palm.height / 2, 0));
	renderer.draw(PALM_COLOR).prism(palm);

	{ // thumb
		renderer.save();
		renderer.translate(Vector3.x(THUMB_OFFSET));
		if (left) {
			renderer.translate(Vector3.y(palm.height));
			renderer.rotate(Vector3.x(Math.PI));
		}
		const extension = Vector3.z(
			Number.remap(
				thumbExtension,
				0, 1,
				MIN_THUMB_EXTENSION,
				MAX_THUMB_EXTENSION
			)
		);
		const angleAxis = Vector3.right.rotate(extension.times(0.5));
		// renderer.stroke(Color.ORANGE, 0.1).arrow(Vector3.zero, angleAxis.times(5));
		renderer.rotate(angleAxis.times(thumbAngle * leftSign));
		renderer.rotate(extension);
		const bend = leftSign * thumbBend * MAX_THUMB_BEND;
		const baseBend = leftSign * baseThumbBend * MAX_BASE_THUMB_BEND;
		finger(baseBend, bend, ...THUMB_LENGTH);
		renderer.restore();
	}

	const splayBend = Math.min(...fingerBends);

	const splayWeights = fingerBends
		.map(bend => (1 - bend) / (1 - splayBend));

	const totalSplayWeight = Number.sum(splayWeights);
	const splayCenter = Number.sum(splayWeights.map((weight, i) => weight * i)) / totalSplayWeight;

	{ // fingers
		renderer.save();
		renderer.translate(Vector3.x(PALM_HEIGHT));
		renderer.translate(Vector3.y(KNUCKLE_WIDTH / 2));
		for (let n = 0; n < FINGER_LENGTHS.length; n++) {
			const i = left ? FINGER_LENGTHS.length - n - 1 : n;
			const splayOffset = leftSign * (i - splayCenter) * splay / totalSplayWeight;
			const lengths = FINGER_LENGTHS[i];
			const bend = fingerBends[i];
			const baseBend = baseFingerBends[i];
			const splayWeight = splayWeights[i];
			renderer.save();
			renderer.rotate(Vector3.z(splayWeight * splayOffset * MAX_SPLAY));
			finger(
				baseBend * MAX_BASE_FINGER_BEND,
				bend * MAX_FINGER_BEND,
				...lengths
			);
			renderer.restore();
			renderer.translate(Vector3.y(KNUCKLE_WIDTH));
		}
		renderer.restore();
	}

	renderer.restore();
};