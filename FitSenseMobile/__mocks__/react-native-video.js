const React = require('react');
const { View } = require('react-native');

const Video = React.forwardRef((props, ref) => {
  React.useImperativeHandle(ref, () => ({
    seek: jest.fn(),
    pause: jest.fn(),
    resume: jest.fn(),
    presentFullscreenPlayer: jest.fn(),
    dismissFullscreenPlayer: jest.fn(),
  }));

  return React.createElement(View, {
    testID: props.testID || 'react-native-video',
    ...props,
  });
});

module.exports = Video;
module.exports.default = Video;

