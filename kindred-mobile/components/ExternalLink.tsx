
import { Link, type Href } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import type { ComponentProps } from 'react';
import { Platform } from 'react-native';

type ExternalLinkProps = Omit<
  ComponentProps<typeof Link>,
  'href'
> & {
  href: Href;
};

export function ExternalLink(props: ExternalLinkProps) {
  const { href, onPress, ...otherProps } = props;

  return (
    <Link
      target="_blank"
      {...otherProps}
      href={href}
      onPress={(event) => {
        onPress?.(event);

        if (event.defaultPrevented) {
          return;
        }

        if (Platform.OS !== 'web') {
          event.preventDefault();

          const url = String(href);

          void WebBrowser.openBrowserAsync(url);
        }
      }}
    />
  );
}
