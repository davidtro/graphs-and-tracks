/** The "Drawing Instructions": how to use the sketching editor, ported from the legacy program (gt2.t, GiveHelp). */
export interface InstructionStep {
	title: string
	/** Paragraphs; text between ** ** is shown in bold */
	lines: string[]
}

export const DRAWING_INSTRUCTIONS: InstructionStep[] = [
	{
		title: 'Welcome to Part II -- From Motion to Graphs',
		lines: [
			'This program will give you practice sketching graphs of position, velocity and acceleration. We will show you simple examples of motion, and ask you to sketch the corresponding graphs.',
			'You will be using the **drawing editor** on the right to sketch your graphs. Press **Next** to learn how it works. The canvas is blank here, so you can try each tool as you read.',
			'The instructions cover how to: create a segment, edit a segment, delete a segment, clip or restore a curved segment, and get feedback.'
		]
	},
	{
		title: 'To create a segment',
		lines: [
			'1. **Click on a drawing icon** to select a line, or one of three kinds of curve: half parabola, full parabola, or free-hand curve. (The curves are segments of parabolas.)',
			'2. **Move the pointer** into the drawing region.',
			'3. **Press and hold down the button** as you drag the mouse (or your finger), then **release**. Editing handles appear on the segment. To hide the handles, click on the pointer icon.'
		]
	},
	{
		title: 'To edit a segment',
		lines: [
			'1. **Click** near the segment you want to move or modify. The selected segment appears with handles.',
			'2. To move a segment, **point to** a big handle, or to modify it, to a small handle.',
			'3. **Press and hold down the button** as you drag the handle; then **release the button.**',
			'Curved segments may be inverted by dragging.'
		]
	},
	{
		title: 'To delete a segment',
		lines: [
			'1. **Select a segment** by clicking on it.',
			'2. **Press the Backspace (delete) key** to remove it.',
			'3. **Alternatively,** use the **Delete** button above the graphs to delete the **selected segment**, or **Clear all** to delete all segments.',
			'**CAUTION:** Clear all will eliminate ALL your graphs.'
		]
	},
	{
		title: 'To clip or restore a curved segment',
		lines: [
			'1. **Select a curved segment** by clicking near it.',
			'2. **Click on the Clip/Restore icon** (a curve with a line through it) in the toolbox.',
			'3. **Click and drag from** a point beyond the curve **to** a point within the curve. **Release** the button to clip. Drag from left to right or right to left.',
			'4. To restore a clipped piece, **click on the icon**, then **click and drag** from a point within the curve to anywhere beyond it.',
			'5. To restore an entire curve, **select** it and press the **Restore** button.'
		]
	},
	{
		title: 'To get feedback',
		lines: [
			'Click on the **?** icon at any time, or press the **Enter** key.',
			'We will analyze your graphs and suggest ways to make them conform to actual motions of the ball on the tracks. You will see such an example of motion when you go on to the **Tutorial**.'
		]
	}
]
